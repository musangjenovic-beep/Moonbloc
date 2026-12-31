'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vscode = require('vscode');

/** @type {vscode.WebviewPanel | undefined} */
let activePanel;
/** @type {vscode.FileSystemWatcher | undefined} */
let activeWatcher;
/** @type {vscode.FileSystemWatcher | undefined} */
let activeCaptureWatcher;
/** @type {vscode.FileSystemWatcher | undefined} */
let activeActivityWatcher;
/** @type {vscode.FileSystemWatcher | undefined} */
let activeCommandWatcher;
/** @type {string | undefined} */
let activeProjectPath;
/** @type {http.Server | undefined} */
let staticServer;
/** @type {string | undefined} */
let staticServerUrl;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
};

function stopStaticServer() {
  if (staticServer) {
    try {
      staticServer.close();
    } catch {
      // Ignore close errors during teardown
    }
    staticServer = undefined;
    staticServerUrl = undefined;
  }
}

async function ensureStaticServer(studioDir) {
  if (staticServer && staticServerUrl) return staticServerUrl;
  const baseDir = path.resolve(studioDir);
  const basePrefix = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;

  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }
    const rawUrl = req.url || '/';
    let pathname = '/';
    try {
      pathname = decodeURIComponent(new URL(rawUrl, 'http://127.0.0.1').pathname);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    let target = path.resolve(baseDir, rel);
    if (target !== baseDir && !target.startsWith(basePrefix)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      target = path.join(baseDir, 'index.html');
    }
    if (!fs.existsSync(target)) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(target).pipe(res);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    server.close();
    throw new Error('Impossible de démarrer le serveur local d’aperçu.');
  }
  staticServer = server;
  staticServerUrl = `http://127.0.0.1:${addr.port}/`;
  return staticServerUrl;
}

function normalizeForCompare(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function getWorkspaceRoot(explicitUri) {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (folder) return folder.uri.fsPath;
  const candidate = explicitUri?.fsPath || vscode.window.activeTextEditor?.document?.uri?.fsPath;
  if (candidate && candidate.toLowerCase().endsWith('.moonbloc.json')) {
    return path.dirname(candidate);
  }
  return undefined;
}

function resolveInsideWorkspace(workspaceRoot, targetPath) {
  const resolved = path.resolve(workspaceRoot, targetPath);
  const rootCmp = normalizeForCompare(workspaceRoot);
  const targetCmp = normalizeForCompare(resolved);
  const prefix = rootCmp.endsWith(path.sep) ? rootCmp : `${rootCmp}${path.sep}`;
  if (targetCmp !== rootCmp && !targetCmp.startsWith(prefix)) {
    throw new Error('Le chemin doit rester à l’intérieur du workspace ouvert.');
  }
  return resolved;
}

function safeNonce() {
  return crypto.randomBytes(16).toString('base64');
}

function isSafeHttpUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function createStarterProject(title = 'Projet Moonbloc MCP') {
  const now = Date.now();
  return {
    timelineVersion: 2,
    id: `proj-${now}`,
    title,
    createdAt: now,
    updatedAt: now,
    duration: 6,
    format: '9:16',
    scenePreset: 'avenue',
    lighting: 'sun',
    weather: 'clear',
    busSpeed: 1,
    busEnabled: false,
    motoEnabled: false,
    carEnabled: false,
    fountainHeight: 1,
    crowdEnabled: false,
    autoCamera: true,
    cameraShakeEnabled: false,
    audioEnabled: true,
    audioVolume: 0.85,
    musicDuckingEnabled: true,
    lipSyncEnabled: true,
    speechEnabled: true,
    bubblesEnabled: true,
    subtitlesEnabled: true,
    subtitleScale: 1,
    subtitlePositionY: 74,
    filterPreset: 'none',
    brightness: 1,
    contrast: 1,
    saturation: 1,
    vignette: 0.15,
    exportQuality: '1080p',
    exportFps: 30,
    exportBitrateQuality: 'high',
    showGuideFrame: false,
    scenes: [
      {
        id: `scene-${now}`,
        name: 'Scène 1',
        start: 0,
        end: 6,
        scenePreset: 'avenue',
        lighting: 'sun',
        weather: 'clear',
        transition: 'none',
        transitionDuration: 0.5,
        busEnabled: false,
        motoEnabled: false,
        carEnabled: false,
        crowdEnabled: false,
        characterStates: {},
      },
    ],
    sceneObjects: [],
    characters: [],
    subtitles: [],
    audioClips: [],
    vfxClips: [],
    cameraKeyframes: [],
    cameraShots: [],
  };
}

async function resolveProjectFile(explicitUri) {
  const workspaceRoot = getWorkspaceRoot(explicitUri);
  if (!workspaceRoot) {
    const choice = await vscode.window.showWarningMessage(
      'Ouvrez un dossier de travail dans VS Code pour utiliser Moonbloc.',
      'Ouvrir un dossier…'
    );
    if (choice === 'Ouvrir un dossier…') {
      const picked = await vscode.window.showOpenDialog({
        canSelectFolders: true,
        canSelectFiles: false,
        canSelectMany: false,
        openLabel: 'Ouvrir le dossier Moonbloc',
      });
      if (picked && picked[0]) {
        await vscode.commands.executeCommand('vscode.openFolder', picked[0]);
      }
    }
    return undefined;
  }
  if (explicitUri?.fsPath && explicitUri.fsPath.endsWith('.json')) {
    return resolveInsideWorkspace(workspaceRoot, explicitUri.fsPath);
  }
  const activeEditorPath = vscode.window.activeTextEditor?.document?.uri?.fsPath;
  if (activeEditorPath && activeEditorPath.endsWith('.moonbloc.json')) {
    return resolveInsideWorkspace(workspaceRoot, activeEditorPath);
  }
  const found = await vscode.workspace.findFiles('**/*.moonbloc.json', '**/node_modules/**', 5);
  if (found.length > 0) {
    return resolveInsideWorkspace(workspaceRoot, found[0].fsPath);
  }
  const config = vscode.workspace.getConfiguration('moonbloc');
  const defaultName = String(config.get('defaultProjectFile') || 'project.moonbloc.json');
  return resolveInsideWorkspace(workspaceRoot, defaultName);
}

function readProjectSafe(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function sendPromptToAiChat(userRequest, context = {}) {
  const workspaceRoot = getWorkspaceRoot();
  const relFile =
    workspaceRoot && activeProjectPath
      ? path.relative(workspaceRoot, activeProjectPath)
      : 'project.moonbloc.json';
  const previewPath = workspaceRoot
    ? path.join(workspaceRoot, '.moonbloc-preview.png')
    : undefined;
  const hasPreview = Boolean(previewPath && fs.existsSync(previewPath));

  const lines = [
    `Modifie le projet Moonbloc « ${relFile} » via le serveur MCP Moonbloc :`,
    String(userRequest || '').trim(),
  ];
  if (context.sceneName) lines.push(`Scène active : ${context.sceneName}`);
  if (context.shotLabel) lines.push(`Plan actif : ${context.shotLabel}`);
  if (hasPreview) {
    lines.push('Une capture visuelle récente est disponible via l’outil MCP `get_preview_image`.');
  }
  const prompt = lines.join('\n');

  await vscode.env.clipboard.writeText(prompt);
  try {
    await vscode.commands.executeCommand('workbench.action.chat.open', { query: prompt });
    vscode.window.showInformationMessage('Demande envoyée au chat IA (et copiée dans le presse-papiers).');
  } catch {
    vscode.window.showInformationMessage(
      'Demande copiée ! Collez-la dans votre chat IA connecté au MCP Moonbloc.'
    );
  }
}

function savePreviewPngDataUrl(dataUrl) {
  const workspaceRoot = getWorkspaceRoot(
    activeProjectPath ? { fsPath: activeProjectPath } : undefined
  );
  if (!workspaceRoot) throw new Error('Aucun workspace ouvert.');
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('Format de capture PNG invalide.');
  }
  const base64 = dataUrl.slice('data:image/png;base64,'.length);
  if (base64.length > 12_000_000) {
    throw new Error('Image trop volumineuse.');
  }
  const outPath = resolveInsideWorkspace(workspaceRoot, '.moonbloc-preview.png');
  fs.writeFileSync(outPath, Buffer.from(base64, 'base64'));
  return outPath;
}

function buildHtml({ webview, localStudioUrl, studioUrl, projectFileName }) {
  const nonce = safeNonce();
  const baseIframeSrc = isSafeHttpUrl(studioUrl)
    ? studioUrl.trim()
    : isSafeHttpUrl(localStudioUrl)
      ? localStudioUrl.trim()
      : '';
  const iframeSrc = baseIframeSrc
    ? `${baseIframeSrc}${baseIframeSrc.includes('?') ? '&' : '?'}viewer=1`
    : '';

  const cspFrameSrc = iframeSrc ? new URL(iframeSrc).origin : "'none'";
  const cspConnectSrc = iframeSrc
    ? `${webview.cspSource} ${new URL(iframeSrc).origin} https: http:`
    : `${webview.cspSource} https: http:`;

  const titleSafe = escapeHtml(projectFileName || 'project.moonbloc.json');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: https:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; frame-src ${cspFrameSrc}; connect-src ${cspConnectSrc};" />
  <title>Moonbloc — ${titleSafe}</title>
  <style nonce="${nonce}">
    * { box-sizing: border-box; }
    body {
      margin: 0; height: 100vh; display: flex; flex-direction: column;
      background: #0d1017; color: #f3f4f6;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    header {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 12px; border-bottom: 1px solid rgba(255,255,255,0.1);
      background: #121620; flex-wrap: wrap;
    }
    .brand { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 600; }
    .dot { width: 8px; height: 8px; border-radius: 99px; background: #38bdf8; }
    .meta { color: rgba(255,255,255,0.55); font-weight: 400; font-family: ui-monospace, monospace; font-size: 11px; }
    .actions { display: flex; gap: 6px; flex-wrap: wrap; }
    button {
      border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.06);
      color: #f3f4f6; border-radius: 7px; padding: 5px 10px; font-size: 11px;
      font-weight: 500; cursor: pointer;
    }
    button:hover { background: rgba(255,255,255,0.12); }
    button.primary { background: rgba(56,189,248,0.22); border-color: rgba(56,189,248,0.45); color: #e0f2fe; }
    button.primary:hover { background: rgba(56,189,248,0.34); }
    main { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
    iframe { width: 100%; height: 100%; border: 0; background: #0f1115; }
    .stage-wrap {
      flex: 1; display: flex; flex-direction: column; align-items: center;
      justify-content: center; gap: 10px; padding: 14px; overflow: hidden;
    }
    canvas {
      max-width: 100%; max-height: calc(100vh - 230px);
      border-radius: 12px; border: 1px solid rgba(255,255,255,0.12);
      background: #141926; box-shadow: 0 18px 40px rgba(0,0,0,0.45);
    }
    .transport {
      display: flex; align-items: center; gap: 10px; width: min(640px, 100%);
      padding: 6px 10px; border-radius: 10px; background: rgba(255,255,255,0.04);
      border: 1px solid rgba(255,255,255,0.08); font-size: 11px;
    }
    .transport input[type="range"] { flex: 1; accent-color: #38bdf8; }
    .time { font-family: ui-monospace, monospace; min-width: 68px; text-align: right; color: rgba(255,255,255,0.75); }
    .hint { font-size: 11px; color: rgba(255,255,255,0.5); text-align: center; }
    footer {
      border-top: 1px solid rgba(255,255,255,0.1); background: #121620;
      padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;
    }
    .ai-row { display: flex; gap: 8px; }
    .ai-row input {
      flex: 1; border-radius: 8px; border: 1px solid rgba(255,255,255,0.14);
      background: rgba(0,0,0,0.38); color: #fff; padding: 8px 10px; font-size: 12px;
    }
    .ai-row input:focus { outline: none; border-color: #38bdf8; }
    .status { font-size: 10.5px; color: rgba(255,255,255,0.5); display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  ${
    iframeSrc
      ? ''
      : `<header>
    <div class="brand">
      <span class="dot"></span>
      <span>Moonbloc Aperçu</span>
      <span class="meta" id="fileLabel">${titleSafe}</span>
    </div>
    <div class="actions">
      <button id="btnCapture" title="Enregistrer .moonbloc-preview.png pour que l’IA voie le rendu">Capturer pour l’IA</button>
      <button id="btnDownloadJson">Télécharger JSON</button>
      <button id="btnOpenBrowser">Ouvrir dans le navigateur</button>
    </div>
  </header>`
  }

  <main>
    ${
      iframeSrc
        ? `<iframe id="studioFrame" src="${escapeHtml(iframeSrc)}" allow="autoplay; clipboard-write"></iframe>`
        : `<div class="stage-wrap">
            <canvas id="previewCanvas" width="360" height="640"></canvas>
            <div class="transport">
              <button id="btnPlay" class="primary">Lecture</button>
              <input id="scrubber" type="range" min="0" max="6" step="0.05" value="0" />
              <span class="time" id="timeLabel">0.0 / 6.0s</span>
            </div>
            <div class="hint" id="modeHint">
              Aperçu rapide synchronisé en direct avec MCP. Lancez <code>npm run copy-studio</code> dans <code>vscode-extension/</code> pour embarquer le rendu 3D Three.js complet.
            </div>
          </div>`
    }
  </main>

  ${
    iframeSrc
      ? ''
      : `<footer>
    <div class="ai-row">
      <input id="aiPrompt" type="text" placeholder="Écrivez ce que vous voulez modifier (ex: recule le plan 2, ajoute un dialogue drôle)…" />
      <button id="btnSendAi" class="primary">Envoyer à l’IA</button>
    </div>
    <div class="status">
      <span id="statusText">En attente du fichier .moonbloc.json…</span>
      <span id="summaryText"></span>
    </div>
  </footer>`
  }

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const frame = document.getElementById('studioFrame');
    const canvas = document.getElementById('previewCanvas');
    const ctx = canvas ? canvas.getContext('2d') : null;
    const btnPlay = document.getElementById('btnPlay');
    const scrubber = document.getElementById('scrubber');
    const timeLabel = document.getElementById('timeLabel');
    const statusText = document.getElementById('statusText');
    const summaryText = document.getElementById('summaryText');
    const fileLabel = document.getElementById('fileLabel');
    const aiInput = document.getElementById('aiPrompt');

    let currentProject = null;
    let currentTime = 0;
    let playing = false;
    let lastTick = 0;

    function getActiveScene(proj, t) {
      const scenes = Array.isArray(proj?.scenes) ? proj.scenes : [];
      return scenes.find((s) => t >= s.start && t < s.end) || scenes[scenes.length - 1] || null;
    }

    function getActiveShot(proj, scene, t) {
      if (!scene) return null;
      const local = Math.max(0, t - Number(scene.start || 0));
      const shots = (Array.isArray(proj?.cameraShots) ? proj.cameraShots : [])
        .filter((s) => s.sceneId === scene.id)
        .sort((a, b) => a.start - b.start);
      return shots.find((s) => local >= s.start && local < s.end) || shots[shots.length - 1] || null;
    }

    const PRESET_BG = {
      avenue: ['#1f3a60', '#314e72'],
      marche: ['#7c2d12', '#c2410c'],
      lagune: ['#0f4c5c', '#1e7f8c'],
      classe: ['#374151', '#4b5563'],
      salon: ['#3f2e26', '#6b4f3d'],
      concert: ['#2e1065', '#6d28d9'],
      foot: ['#14532d', '#15803d'],
      boulangerie: ['#78350f', '#a16207'],
      mairie: ['#1e3a8a', '#3b82f6'],
      palais: ['#581c87', '#9333ea'],
      rue_marchande: ['#7f1d1d', '#b91c1c'],
      fete_nuit: ['#0f172a', '#312e81'],
      snack: ['#7c2d12', '#ea580c'],
    };

    function renderFallbackCanvas() {
      if (!canvas || !ctx || !currentProject) return;
      const fmt = currentProject.format || '9:16';
      const targetW = fmt === '16:9' ? 640 : fmt === '1:1' ? 480 : 360;
      const targetH = fmt === '16:9' ? 360 : fmt === '1:1' ? 480 : 640;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const scene = getActiveScene(currentProject, currentTime);
      const shot = getActiveShot(currentProject, scene, currentTime);
      const colors = PRESET_BG[scene?.scenePreset] || ['#1e293b', '#334155'];
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, colors[0]);
      grad.addColorStop(1, colors[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Ground
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, canvas.height * 0.68, canvas.width, canvas.height * 0.32);

      // Characters
      const chars = Array.isArray(currentProject.characters) ? currentProject.characters : [];
      chars.forEach((ch, idx) => {
        const cx = canvas.width * 0.5 + (Number(ch.x || 0) * (canvas.width / 8));
        const baseY = canvas.height * 0.72;
        const h = Math.round(canvas.height * 0.24 * (ch.scale || 1));
        const w = Math.round(h * 0.34);
        ctx.fillStyle = ch.pantsColor || '#1e293b';
        ctx.fillRect(cx - w * 0.45, baseY - h * 0.42, w * 0.9, h * 0.42);
        ctx.fillStyle = ch.shirtColor || '#3b82f6';
        ctx.fillRect(cx - w * 0.55, baseY - h * 0.78, w * 1.1, h * 0.38);
        ctx.fillStyle = ch.skinColor || '#8d5524';
        ctx.fillRect(cx - w * 0.36, baseY - h * 1.06, w * 0.72, h * 0.28);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ch.name || ('Acteur ' + (idx + 1)), cx, baseY + 16);
      });

      // Top HUD
      ctx.fillStyle = 'rgba(0,0,0,0.52)';
      ctx.fillRect(10, 10, canvas.width - 20, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(scene ? scene.name + ' · ' + scene.scenePreset : 'Aucune scène', 20, 29);
      ctx.fillStyle = '#bae6fd';
      ctx.font = '11px monospace';
      ctx.fillText(
        shot ? ('Plan: ' + shot.label + ' (' + shot.type + ')') : 'Plan: vue libre',
        20,
        46
      );

      // Active subtitle
      if (scene) {
        const local = Math.max(0, currentTime - Number(scene.start || 0));
        const sub = (Array.isArray(currentProject.subtitles) ? currentProject.subtitles : []).find(
          (s) => s.sceneId === scene.id && local >= s.start && local <= s.end
        );
        if (sub) {
          ctx.fillStyle = 'rgba(0,0,0,0.72)';
          const boxH = 44;
          ctx.fillRect(16, canvas.height - boxH - 18, canvas.width - 32, boxH);
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(sub.text || '').slice(0, 48), canvas.width / 2, canvas.height - 34);
        }
      }
    }

    function updateUi() {
      const dur = Math.max(1, Number(currentProject?.duration || 6));
      if (scrubber) {
        scrubber.max = String(dur);
        scrubber.value = String(Math.min(dur, currentTime));
      }
      if (timeLabel) {
        timeLabel.textContent = currentTime.toFixed(1) + ' / ' + dur.toFixed(1) + 's';
      }
      if (currentProject && summaryText) {
        const sc = (currentProject.scenes || []).length;
        const ch = (currentProject.characters || []).length;
        const sh = (currentProject.cameraShots || []).length;
        summaryText.textContent = sc + ' scène(s) · ' + ch + ' acteur(s) · ' + sh + ' plan(s) · ' + (currentProject.format || '9:16');
      }
      renderFallbackCanvas();
    }

    function tick(now) {
      if (playing && currentProject) {
        if (!lastTick) lastTick = now;
        const dt = (now - lastTick) / 1000;
        lastTick = now;
        const dur = Math.max(1, Number(currentProject.duration || 6));
        currentTime += dt;
        if (currentTime >= dur) currentTime = 0;
        updateUi();
      } else {
        lastTick = 0;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    let autoCaptureTimer = null;
    function scheduleAutoCapture(delayMs = 950, time = undefined) {
      if (autoCaptureTimer) clearTimeout(autoCaptureTimer);
      autoCaptureTimer = setTimeout(() => {
        autoCaptureTimer = null;
        if (frame && frame.contentWindow) {
          const payload = { type: 'moonbloc:requestCapture', auto: true };
          if (typeof time === 'number' && Number.isFinite(time)) payload.time = time;
          frame.contentWindow.postMessage(payload, '*');
        } else if (canvas) {
          if (typeof time === 'number' && Number.isFinite(time)) {
            currentTime = Math.max(0, time);
            updateUi();
          }
          vscode.postMessage({ type: 'savePreviewPng', dataUrl: canvas.toDataURL('image/png'), auto: true });
        }
      }, delayMs);
    }

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'moonbloc:loadProject' && msg.project) {
        currentProject = msg.project;
        if (fileLabel && msg.fileName) fileLabel.textContent = msg.fileName;
        if (statusText) statusText.textContent = 'Synchronisé en direct · ' + new Date().toLocaleTimeString();
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage(
            { type: 'moonbloc:loadProject', project: msg.project, fileName: msg.fileName, activity: msg.activity },
            '*'
          );
        }
        updateUi();
        scheduleAutoCapture(1000);
      } else if (msg.type === 'moonbloc:activity' && msg.activity) {
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage({ type: 'moonbloc:activity', activity: msg.activity }, '*');
        }
      } else if (msg.type === 'moonbloc:focusPart' || msg.type === 'moonbloc:setFollowAi' || msg.type === 'moonbloc:setViewerMode' || msg.type === 'moonbloc:requestMultiCapture' || msg.type === 'moonbloc:requestInspect') {
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage(msg, '*');
        }
      } else if (msg.type === 'moonbloc:triggerCapture') {
        scheduleAutoCapture(150, typeof msg.time === 'number' ? msg.time : undefined);
      } else if (msg.type === 'moonbloc:previewSaved') {
        if (statusText) {
          statusText.textContent = msg.auto
            ? 'Capture auto prête pour l’IA (' + msg.fileName + ')'
            : 'Capture enregistrée : ' + msg.fileName + ' (prête pour l’IA MCP)';
        }
      } else if (msg.type === 'moonbloc:capturedPng' && msg.dataUrl) {
        vscode.postMessage({ type: 'savePreviewPng', dataUrl: msg.dataUrl, auto: Boolean(msg.auto) });
      } else if (msg.type === 'moonbloc:capturedAngles' && Array.isArray(msg.captures)) {
        vscode.postMessage({
          type: 'saveCapturedAngles',
          requestId: msg.requestId,
          targetId: msg.targetId,
          captures: msg.captures,
        });
      } else if (msg.type === 'moonbloc:inspectReport') {
        vscode.postMessage({
          type: 'saveInspectReport',
          requestId: msg.requestId,
          charId: msg.charId,
          report: msg.report,
        });
      } else if (msg.type === 'moonbloc:viewerFeedback' && msg.note) {
        vscode.postMessage({ type: 'saveViewerFeedback', note: msg.note });
      }
    });

    if (btnPlay) {
      btnPlay.addEventListener('click', () => {
        playing = !playing;
        btnPlay.textContent = playing ? 'Pause' : 'Lecture';
      });
    }
    if (scrubber) {
      scrubber.addEventListener('input', () => {
        currentTime = Number(scrubber.value) || 0;
        updateUi();
      });
    }

    const btnCapture = document.getElementById('btnCapture');
    if (btnCapture) {
      btnCapture.addEventListener('click', () => {
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage({ type: 'moonbloc:requestCapture' }, '*');
          if (statusText) statusText.textContent = 'Capture demandée au studio 3D…';
        } else if (canvas) {
          vscode.postMessage({ type: 'savePreviewPng', dataUrl: canvas.toDataURL('image/png') });
        }
      });
    }

    const btnDownloadJson = document.getElementById('btnDownloadJson');
    if (btnDownloadJson) {
      btnDownloadJson.addEventListener('click', () => {
        vscode.postMessage({ type: 'downloadJson' });
      });
    }

    const btnOpenBrowser = document.getElementById('btnOpenBrowser');
    if (btnOpenBrowser) {
      btnOpenBrowser.addEventListener('click', () => {
        vscode.postMessage({ type: 'openInBrowser' });
      });
    }

    function submitAiEdit() {
      if (!aiInput) return;
      const text = (aiInput.value || '').trim();
      if (!text) return;
      const scene = getActiveScene(currentProject, currentTime);
      const shot = getActiveShot(currentProject, scene, currentTime);
      vscode.postMessage({
        type: 'sendEditToAi',
        prompt: text,
        sceneName: scene?.name || '',
        shotLabel: shot?.label || '',
      });
      aiInput.value = '';
    }
    const btnSendAi = document.getElementById('btnSendAi');
    if (btnSendAi) btnSendAi.addEventListener('click', submitAiEdit);
    if (aiInput) {
      aiInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitAiEdit();
      });
    }

    if (frame) {
      frame.addEventListener('load', () => {
        if (currentProject && frame.contentWindow) {
          frame.contentWindow.postMessage(
            { type: 'moonbloc:loadProject', project: currentProject, fileName: fileLabel?.textContent || '' },
            '*'
          );
          scheduleAutoCapture(1300);
        }
      });
    }

    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
}

function pushProjectToPanel(filePath) {
  if (!activePanel || !filePath) return;
  const project = readProjectSafe(filePath);
  if (!project) return;
  let activity;
  try {
    const actPath = path.join(path.dirname(filePath), '.moonbloc-activity.json');
    if (fs.existsSync(actPath)) {
      activity = JSON.parse(fs.readFileSync(actPath, 'utf8'));
    }
  } catch {
    // ignore activity read error
  }
  activePanel.webview.postMessage({
    type: 'moonbloc:loadProject',
    project,
    fileName: path.basename(filePath),
    ...(activity ? { activity } : {}),
  });
}

function watchProjectFile(filePath) {
  activeWatcher?.dispose();
  activeCaptureWatcher?.dispose();
  activeActivityWatcher?.dispose();
  activeCommandWatcher?.dispose();
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  activeWatcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(dir, base));
  const reload = () => pushProjectToPanel(filePath);
  activeWatcher.onDidChange(reload);
  activeWatcher.onDidCreate(reload);

  activeCaptureWatcher = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(dir, '.moonbloc-capture-request.json')
  );
  const handleCaptureRequest = (uri) => {
    if (!activePanel) return;
    let time;
    try {
      const raw = JSON.parse(fs.readFileSync(uri.fsPath, 'utf8'));
      if (raw && typeof raw.time === 'number' && Number.isFinite(raw.time)) {
        time = Math.max(0, raw.time);
      }
    } catch {
      // Ignore malformed trigger payload
    }
    activePanel.webview.postMessage({
      type: 'moonbloc:triggerCapture',
      ...(typeof time === 'number' ? { time } : {}),
    });
  };
  activeCaptureWatcher.onDidChange(handleCaptureRequest);
  activeCaptureWatcher.onDidCreate(handleCaptureRequest);

  activeActivityWatcher = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(dir, '.moonbloc-activity.json')
  );
  const handleActivity = (uri) => {
    if (!activePanel) return;
    try {
      const activity = JSON.parse(fs.readFileSync(uri.fsPath, 'utf8'));
      if (activity && typeof activity.label === 'string') {
        activePanel.webview.postMessage({ type: 'moonbloc:activity', activity });
      }
    } catch {
      // ignore malformed activity payload
    }
  };
  activeActivityWatcher.onDidChange(handleActivity);
  activeActivityWatcher.onDidCreate(handleActivity);

  activeCommandWatcher = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(dir, '.moonbloc-command-request.json')
  );
  const handleCommand = (uri) => {
    if (!activePanel) return;
    try {
      const cmd = JSON.parse(fs.readFileSync(uri.fsPath, 'utf8'));
      if (!cmd || typeof cmd.type !== 'string') return;
      activePanel.webview.postMessage(cmd);
    } catch {
      // ignore malformed command
    }
  };
  activeCommandWatcher.onDidChange(handleCommand);
  activeCommandWatcher.onDidCreate(handleCommand);
}

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  const openPreview = async (uri) => {
    const filePath = await resolveProjectFile(uri);
    if (!filePath) return;
    activeProjectPath = filePath;

    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, `${JSON.stringify(createStarterProject(), null, 2)}\n`, 'utf8');
    }

    const config = vscode.workspace.getConfiguration('moonbloc');
    const studioUrl = String(config.get('studioUrl') || '').trim();

    if (activePanel) {
      activePanel.reveal(vscode.ViewColumn.Beside);
      watchProjectFile(filePath);
      pushProjectToPanel(filePath);
      return;
    }

    const localRoots = [vscode.Uri.file(path.join(context.extensionPath, 'media'))];
    activePanel = vscode.window.createWebviewPanel(
      'moonblocPreview',
      `Moonbloc · ${path.basename(filePath)}`,
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: localRoots,
      }
    );

    const bundledDir = path.join(context.extensionPath, 'media', 'studio');
    let localStudioUrl = '';
    if (!isSafeHttpUrl(studioUrl) && fs.existsSync(path.join(bundledDir, 'index.html'))) {
      localStudioUrl = await ensureStaticServer(bundledDir);
    }

    activePanel.webview.html = buildHtml({
      webview: activePanel.webview,
      localStudioUrl,
      studioUrl,
      projectFileName: path.basename(filePath),
    });

    activePanel.webview.onDidReceiveMessage(async (msg) => {
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      try {
        if (msg.type === 'ready') {
          pushProjectToPanel(activeProjectPath);
        } else if (msg.type === 'savePreviewPng') {
          const outPath = savePreviewPngDataUrl(msg.dataUrl);
          activePanel?.webview.postMessage({
            type: 'moonbloc:previewSaved',
            fileName: path.basename(outPath),
            auto: Boolean(msg.auto),
          });
          if (!msg.auto) {
            vscode.window.showInformationMessage(
              `Capture enregistrée (${path.basename(outPath)}). L’IA MCP peut maintenant la voir via get_preview_image.`
            );
          }
        } else if (msg.type === 'downloadJson') {
          if (!activeProjectPath || !fs.existsSync(activeProjectPath)) return;
          const dest = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(path.basename(activeProjectPath)),
            filters: { 'Projet Moonbloc JSON': ['json'] },
          });
          if (dest) {
            fs.copyFileSync(activeProjectPath, dest.fsPath);
            vscode.window.showInformationMessage(`Projet enregistré dans ${dest.fsPath}`);
          }
        } else if (msg.type === 'openInBrowser') {
          await vscode.commands.executeCommand('moonbloc.exportVideoInBrowser');
        } else if (msg.type === 'saveCapturedAngles' && Array.isArray(msg.captures)) {
          const workspaceRoot = getWorkspaceRoot();
          if (workspaceRoot) {
            const anglesDir = resolveInsideWorkspace(workspaceRoot, '.moonbloc-angles');
            fs.mkdirSync(anglesDir, { recursive: true });
            const saved = [];
            for (const item of msg.captures) {
              if (!item || typeof item.angle !== 'string' || typeof item.dataUrl !== 'string') continue;
              if (!item.dataUrl.startsWith('data:image/png;base64,')) continue;
              const safeAngle = item.angle.replace(/[^a-z0-9_-]/gi, '_');
              const outFile = path.join(anglesDir, `${safeAngle}.png`);
              fs.writeFileSync(outFile, Buffer.from(item.dataUrl.slice('data:image/png;base64,'.length), 'base64'));
              saved.push({ angle: safeAngle, file: path.relative(workspaceRoot, outFile) });
            }
            const metaPath = resolveInsideWorkspace(workspaceRoot, '.moonbloc-angles-meta.json');
            fs.writeFileSync(
              metaPath,
              JSON.stringify({ requestId: msg.requestId || null, targetId: msg.targetId || null, saved, timestamp: Date.now() }, null, 2),
              'utf8'
            );
          }
        } else if (msg.type === 'saveInspectReport') {
          const workspaceRoot = getWorkspaceRoot();
          if (workspaceRoot) {
            const reportPath = resolveInsideWorkspace(workspaceRoot, '.moonbloc-inspect-report.json');
            fs.writeFileSync(
              reportPath,
              JSON.stringify({ requestId: msg.requestId || null, charId: msg.charId || '', report: msg.report || null, timestamp: Date.now() }, null, 2),
              'utf8'
            );
          }
        } else if (msg.type === 'saveViewerFeedback' && msg.note && typeof msg.note.text === 'string') {
          const workspaceRoot = getWorkspaceRoot();
          if (workspaceRoot) {
            let shotFile = '';
            if (typeof msg.note.screenshotDataUrl === 'string' && msg.note.screenshotDataUrl.startsWith('data:image/png;base64,')) {
              const outPath = savePreviewPngDataUrl(msg.note.screenshotDataUrl);
              shotFile = path.relative(workspaceRoot, outPath);
            }
            const fbPath = resolveInsideWorkspace(workspaceRoot, '.moonbloc-feedback.json');
            let list = [];
            if (fs.existsSync(fbPath)) {
              try {
                const parsed = JSON.parse(fs.readFileSync(fbPath, 'utf8'));
                if (Array.isArray(parsed)) list = parsed;
              } catch {
                list = [];
              }
            }
            const entry = {
              id: msg.note.id || `fb_${Date.now()}`,
              text: msg.note.text,
              targetPart: msg.note.targetPart || null,
              targetId: msg.note.targetId || null,
              time: typeof msg.note.time === 'number' ? msg.note.time : null,
              screenshotFile: shotFile || null,
              createdAt: msg.note.createdAt || Date.now(),
              status: 'pending',
            };
            list.push(entry);
            fs.writeFileSync(fbPath, `${JSON.stringify(list.slice(-30), null, 2)}\n`, 'utf8');
            vscode.window.showInformationMessage(`Demande enregistrée pour l’IA MCP : « ${entry.text} »`);
            await sendPromptToAiChat(entry.text, {
              sceneName: entry.targetPart ? `zone: ${entry.targetPart}` : '',
              shotLabel: entry.time !== null ? `${entry.time}s` : '',
            });
          }
        } else if (msg.type === 'sendEditToAi') {
          await sendPromptToAiChat(msg.prompt, {
            sceneName: typeof msg.sceneName === 'string' ? msg.sceneName : '',
            shotLabel: typeof msg.shotLabel === 'string' ? msg.shotLabel : '',
          });
        }
      } catch (err) {
        vscode.window.showErrorMessage(err instanceof Error ? err.message : 'Erreur Moonbloc.');
      }
    });

    activePanel.onDidDispose(() => {
      activePanel = undefined;
      activeWatcher?.dispose();
      activeWatcher = undefined;
      activeCaptureWatcher?.dispose();
      activeCaptureWatcher = undefined;
      activeActivityWatcher?.dispose();
      activeActivityWatcher = undefined;
      activeCommandWatcher?.dispose();
      activeCommandWatcher = undefined;
      stopStaticServer();
    });

    watchProjectFile(filePath);
  };

  const configureMcp = async () => {
    const workspaceRoot = getWorkspaceRoot();
    if (!workspaceRoot) {
      vscode.window.showWarningMessage('Ouvrez d’abord un dossier de travail dans VS Code.');
      return;
    }
    const config = vscode.workspace.getConfiguration('moonbloc');
    const defaultProjectFile = String(config.get('defaultProjectFile') || 'project.moonbloc.json');
    const mcpServerPath = path.join(context.extensionPath, 'mcp-server.mjs');
    const vscodeDir = resolveInsideWorkspace(workspaceRoot, '.vscode');
    const mcpJsonPath = resolveInsideWorkspace(workspaceRoot, path.join('.vscode', 'mcp.json'));

    let existing = { servers: {} };
    if (fs.existsSync(mcpJsonPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(mcpJsonPath, 'utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          existing = {
            ...parsed,
            servers:
              parsed.servers && typeof parsed.servers === 'object' && !Array.isArray(parsed.servers)
                ? { ...parsed.servers }
                : {},
          };
        }
      } catch {
        // Keep clean fresh structure if malformed
      }
    }

    existing.servers.moonbloc = {
      type: 'stdio',
      command: 'node',
      args: [mcpServerPath],
      env: {
        MOONBLOC_WORKSPACE: workspaceRoot,
        MOONBLOC_PROJECT_FILE: defaultProjectFile,
      },
    };

    fs.mkdirSync(vscodeDir, { recursive: true });
    fs.writeFileSync(mcpJsonPath, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');
    vscode.window.showInformationMessage(
      'Serveur MCP Moonbloc configuré dans .vscode/mcp.json ! Redémarrez le serveur MCP dans VS Code.'
    );
  };

  const createProjectFile = async () => {
    const workspaceRoot = getWorkspaceRoot();
    if (!workspaceRoot) {
      vscode.window.showWarningMessage('Ouvrez un dossier de travail dans VS Code.');
      return;
    }
    const title = await vscode.window.showInputBox({
      prompt: 'Titre du nouveau projet vidéo Moonbloc',
      value: 'Mon film Moonbloc',
    });
    if (!title) return;
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'project';
    const filePath = resolveInsideWorkspace(workspaceRoot, `${slug}.moonbloc.json`);
    fs.writeFileSync(filePath, `${JSON.stringify(createStarterProject(title), null, 2)}\n`, 'utf8');
    await openPreview(vscode.Uri.file(filePath));
  };

  const sendEditToAiCommand = async () => {
    const text = await vscode.window.showInputBox({
      prompt: 'Que voulez-vous modifier dans le projet Moonbloc ? (envoyé à votre IA MCP)',
      placeHolder: 'Ex : recule le plan 2, ajoute un dialogue entre les deux personnages…',
    });
    if (!text) return;
    await sendPromptToAiChat(text);
  };

  const exportVideoInBrowser = async () => {
    const studioUrl = String(vscode.workspace.getConfiguration('moonbloc').get('studioUrl') || '').trim();
    if (isSafeHttpUrl(studioUrl)) {
      await vscode.env.openExternal(vscode.Uri.parse(studioUrl));
      return;
    }
    const bundledDir = path.join(context.extensionPath, 'media', 'studio');
    if (fs.existsSync(path.join(bundledDir, 'index.html'))) {
      const url = await ensureStaticServer(bundledDir);
      await vscode.env.openExternal(vscode.Uri.parse(url));
      return;
    }
    vscode.window.showInformationMessage(
      'Pour exporter la vidéo depuis le navigateur, configurez « moonbloc.studioUrl » ou lancez « npm run copy-studio ».'
    );
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('moonbloc.openPreview', openPreview),
    vscode.commands.registerCommand('moonbloc.configureMcp', configureMcp),
    vscode.commands.registerCommand('moonbloc.createProjectFile', createProjectFile),
    vscode.commands.registerCommand('moonbloc.sendEditToAi', sendEditToAiCommand),
    vscode.commands.registerCommand('moonbloc.exportVideoInBrowser', exportVideoInBrowser)
  );
}

function deactivate() {
  activeWatcher?.dispose();
  activeCaptureWatcher?.dispose();
  activeActivityWatcher?.dispose();
  activeCommandWatcher?.dispose();
  activePanel?.dispose();
  stopStaticServer();
}

module.exports = { activate, deactivate };
