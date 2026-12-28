import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.resolve(__dirname, '../mcp-server.mjs');

function startClient(env) {
  const proc = spawn(process.execPath, [serverPath], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const rl = readline.createInterface({ input: proc.stdout });
  const pending = new Map();
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    const resolve = pending.get(msg.id);
    if (resolve) {
      pending.delete(msg.id);
      resolve(msg);
    }
  });
  const send = (payload) =>
    new Promise((resolve) => {
      pending.set(payload.id, resolve);
      proc.stdin.write(`${JSON.stringify(payload)}\n`);
    });
  const close = () =>
    new Promise((resolve) => {
      proc.once('exit', resolve);
      proc.kill();
    });
  return { send, close };
}

test('local stdio MCP server manages .moonbloc.json with zero-gap packing and preview image', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonbloc-ext-'));
  const client = startClient({
    MOONBLOC_WORKSPACE: tmpDir,
    MOONBLOC_PROJECT_FILE: 'demo.moonbloc.json',
  });
  try {
    const init = await client.send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26' },
    });
    assert.equal(init.result.protocolVersion, '2025-03-26');

    const tools = await client.send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.ok(tools.result.tools.some((t) => t.name === 'get_preview_image'));

    await client.send({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'create_project', arguments: { title: 'Test VS Code', format: '9:16' } },
    });

    const sc = await client.send({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'add_scene', arguments: { name: 'Scène 2', scenePreset: 'concert', duration: 4 } },
    });
    assert.equal(sc.result.structuredContent.scene.start, 6);
    assert.equal(sc.result.structuredContent.scene.end, 10);

    const ch = await client.send({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'add_character', arguments: { name: 'Grace' } },
    });
    const charId = ch.result.structuredContent.character.id;

    const s1 = await client.send({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'add_camera_shot', arguments: { sceneId: sc.result.structuredContent.scene.id, type: 'wide', duration: 1.5 } },
    });
    const s2 = await client.send({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'add_camera_shot',
        arguments: {
          sceneId: sc.result.structuredContent.scene.id,
          type: 'extreme_closeup',
          duration: 1.2,
          targetCharId: charId,
        },
      },
    });
    assert.equal(s2.result.structuredContent.shot.start, 1.5);
    assert.equal(s2.result.structuredContent.shot.fov, 33);

    const rep = await client.send({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: { name: 'replace_camera_shot', arguments: { shotId: s1.result.structuredContent.shot.id, type: 'closeup' } },
    });
    assert.equal(rep.result.structuredContent.shot.type, 'closeup');
    assert.equal(rep.result.structuredContent.shot.end, 1.5);

    // Save a tiny 1x1 PNG preview and verify MCP returns it as an image block
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    fs.writeFileSync(path.join(tmpDir, '.moonbloc-preview.png'), tinyPng);
    const imgRes = await client.send({
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'get_preview_image', arguments: {} },
    });
    const imgBlock = imgRes.result.content.find((c) => c.type === 'image');
    assert.ok(imgBlock);
    assert.equal(imgBlock.mimeType, 'image/png');
    assert.ok(fs.existsSync(path.join(tmpDir, 'demo.moonbloc.json')));
  } finally {
    await client.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('local stdio MCP server rejects project paths outside the workspace', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonbloc-ext-sec-'));
  const client = startClient({
    MOONBLOC_WORKSPACE: tmpDir,
    MOONBLOC_PROJECT_FILE: '../escape.moonbloc.json',
  });
  try {
    const res = await client.send({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'get_project', arguments: {} },
    });
    assert.equal(res.result.isError, true);
  } finally {
    await client.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
