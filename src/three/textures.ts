import * as THREE from 'three';
import type { ExpressionType, LightingMood, MouthViseme, ShirtPattern } from '../types/studio';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createSkyGradientTexture(mood: LightingMood): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  if (mood === 'sun') {
    grad.addColorStop(0.0, '#1456cc');
    grad.addColorStop(0.28, '#2d82ef');
    grad.addColorStop(0.56, '#76befc');
    grad.addColorStop(0.8, '#cde8ff');
    grad.addColorStop(1.0, '#eef7ff');
  } else if (mood === 'golden') {
    grad.addColorStop(0.0, '#275599');
    grad.addColorStop(0.32, '#7aa0cb');
    grad.addColorStop(0.58, '#f5bf7e');
    grad.addColorStop(0.84, '#ffe1ab');
    grad.addColorStop(1.0, '#fff4d6');
  } else if (mood === 'sunset') {
    grad.addColorStop(0.0, '#1b1d4a');
    grad.addColorStop(0.26, '#5c3170');
    grad.addColorStop(0.54, '#cc526d');
    grad.addColorStop(0.78, '#f79557');
    grad.addColorStop(1.0, '#ffdaa1');
  } else {
    grad.addColorStop(0.0, '#040818');
    grad.addColorStop(0.36, '#0b1636');
    grad.addColorStop(0.72, '#1b2b59');
    grad.addColorStop(1.0, '#2a3d6e');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  const drawCloud = (cx: number, cy: number, scale: number, tintTop: string, tintShade: string) => {
    const puffs = [
      [0, 0, 64, 24],
      [-42, 4, 44, 18],
      [44, 5, 48, 18],
      [-22, -16, 36, 22],
      [14, -20, 42, 24],
      [38, -8, 28, 16],
    ];
    ctx.fillStyle = tintShade;
    for (const [ox, oy, rx, ry] of puffs) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * scale, cy + (oy + 5) * scale, rx * scale, ry * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = tintTop;
    for (const [ox, oy, rx, ry] of puffs) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * scale, cy + oy * scale, rx * scale * 0.96, ry * scale * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (mood === 'sun' || mood === 'golden') {
    const topCol = mood === 'sun' ? 'rgba(255,255,255,0.82)' : 'rgba(255,244,218,0.78)';
    const shadeCol = mood === 'sun' ? 'rgba(186,220,255,0.45)' : 'rgba(244,185,130,0.38)';
    drawCloud(130, 130, 1.1, topCol, shadeCol);
    drawCloud(410, 96, 1.25, topCol, shadeCol);
    drawCloud(720, 128, 1.0, topCol, shadeCol);
    drawCloud(920, 155, 0.9, topCol, shadeCol);
    drawCloud(260, 195, 0.78, topCol, shadeCol);
    drawCloud(585, 188, 0.85, topCol, shadeCol);
    drawCloud(830, 212, 0.72, topCol, shadeCol);
    drawCloud(60, 215, 0.7, topCol, shadeCol);
  } else if (mood === 'sunset') {
    drawCloud(190, 145, 1.15, 'rgba(255,200,165,0.55)', 'rgba(130,55,95,0.4)');
    drawCloud(540, 125, 1.25, 'rgba(255,210,168,0.52)', 'rgba(120,52,98,0.38)');
    drawCloud(860, 160, 1.0, 'rgba(255,190,150,0.48)', 'rgba(115,48,92,0.35)');
  } else {
    // Rich starfield
    for (let i = 0; i < 160; i++) {
      const sx = (i * 257 + 41) % 1024;
      const sy = (i * 97 + 19) % 290;
      const sr = i % 5 === 0 ? 2.1 : i % 3 === 0 ? 1.4 : 0.85;
      ctx.fillStyle = i % 7 === 0 ? 'rgba(254,240,138,0.9)' : 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft distant festive fireworks / bokeh glows for night scenes
    const bursts = [
      { x: 220, y: 120, color: '#fbbf24' },
      { x: 640, y: 105, color: '#38bdf8' },
      { x: 840, y: 140, color: '#f472b6' },
    ];
    for (const b of bursts) {
      for (let ring = 0; ring < 2; ring++) {
        const count = ring === 0 ? 10 : 14;
        const rad = ring === 0 ? 22 : 42;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + ring * 0.25;
          const bx = b.x + Math.cos(ang) * rad;
          const by = b.y + Math.sin(ang) * rad * 0.85;
          ctx.fillStyle = b.color;
          ctx.globalAlpha = ring === 0 ? 0.42 : 0.22;
          ctx.beginPath();
          ctx.arc(bx, by, ring === 0 ? 4.2 : 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#363b45';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 3600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139 + Math.floor(i / 512) * 19) % 512;
    const shade = 44 + ((i * 29) % 24);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slight tire wear tracks
  const wear = ctx.createLinearGradient(0, 0, 512, 0);
  wear.addColorStop(0, 'rgba(0,0,0,0.22)');
  wear.addColorStop(0.18, 'rgba(255,255,255,0.03)');
  wear.addColorStop(0.32, 'rgba(0,0,0,0.12)');
  wear.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  wear.addColorStop(0.68, 'rgba(0,0,0,0.12)');
  wear.addColorStop(0.84, 'rgba(255,255,255,0.03)');
  wear.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, 512, 512);

  // Side white lines
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.fillRect(18, 0, 12, 512);
  ctx.fillRect(482, 0, 12, 512);

  // Center yellow dashed line
  ctx.fillStyle = '#facc15';
  for (let y = 24; y < 512; y += 160) {
    ctx.fillRect(245, y, 22, 92);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 1, 5);
}

export function createCrosswalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#363b45';
  ctx.fillRect(0, 0, 512, 256);

  // Asphalt noise
  for (let i = 0; i < 1600; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 256;
    const s = 45 + (i % 20);
    ctx.fillStyle = `rgb(${s},${s + 3},${s + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Bold white zebra stripes (matching the TikTok reference!)
  ctx.fillStyle = '#f8fafc';
  const stripes = 6;
  const gap = 512 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillRect(i * gap + 12, 20, gap - 24, 216);
  }

  // Yellow center tick visible between stripes
  ctx.fillStyle = '#facc15';
  ctx.fillRect(245, 195, 22, 55);
  ctx.fillRect(245, 6, 22, 42);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 4;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // subtle speckles
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(71,85,105,0.08)';
    ctx.fillRect((i * 41) % 256, (i * 89) % 256, 3, 3);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 1, 14);
}

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#3cb043';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = (i * 71) % 256;
    const y = (i * 113) % 256;
    ctx.fillStyle = i % 3 === 0 ? '#55c758' : i % 3 === 1 ? '#2f9937' : '#65d45f';
    ctx.fillRect(x, y, 4, 8);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 8, 8);
}

export function createWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 16, 128, 128, 128);
  g.addColorStop(0, '#7dd3fc');
  g.addColorStop(0.5, '#0ea5e9');
  g.addColorStop(1, '#0284c7');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(224,242,254,0.45)';
  ctx.lineWidth = 4;
  for (const r of [34, 64, 92, 114]) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(10, 14, 24, 0.55)');
  grad.addColorStop(0.55, 'rgba(10, 14, 24, 0.24)');
  grad.addColorStop(1, 'rgba(10, 14, 24, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createShirtTextureFromDataUrl(
  dataUrl: string,
  fallbackColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = fallbackColor;
  ctx.fillRect(0, 0, 256, 256);
  const tex = finalizeColorTexture(canvas, maxAnisotropy);
  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, 256, 256);
    tex.needsUpdate = true;
  };
  img.src = dataUrl;
  return tex;
}

export function createShirtTexture(
  pattern: ShirtPattern,
  primary: string,
  accent: string,
  maxAnisotropy: number,
  customDataUrl?: string
): THREE.CanvasTexture {
  if (pattern === 'custom' && customDataUrl) {
    return createShirtTextureFromDataUrl(customDataUrl, primary, maxAnisotropy);
  }
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'plaid') {
    // Crisp blue/white gingham plaid like the screenshot character!
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.72;
    for (let x = 0; x < 256; x += 36) {
      ctx.fillRect(x, 0, 14, 256);
    }
    for (let y = 0; y < 256; y += 36) {
      ctx.fillRect(0, y, 256, 14);
    }
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#ffffff';
    for (let x = 18; x < 256; x += 36) {
      ctx.fillRect(x, 0, 4, 256);
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'stripes') {
    ctx.fillStyle = accent;
    for (let y = 0; y < 256; y += 34) {
      ctx.fillRect(0, y, 256, 16);
    }
  } else if (pattern === 'wax') {
    // Vibrant African wax geometric diamonds & circles
    ctx.fillStyle = accent;
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 64) {
        ctx.save();
        ctx.translate(x + 32, y + 32);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-18, -18, 36, 36);
        ctx.fillStyle = primary;
        ctx.fillRect(-9, -9, 18, 18);
        ctx.restore();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
      }
    }
  } else if (pattern === 'sport') {
    // Jersey collar + chest stripe + bold number
    ctx.fillStyle = accent;
    ctx.fillRect(0, 118, 256, 28);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 146, 256, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 92px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('10', 128, 134);
  } else if (pattern === 'suit') {
    // Upgraded tailored suit: crisp dark shading, notched lapels, structured white shirt, silk tie + gold clip, pocket square & double buttons
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    const jacketShade = ctx.createLinearGradient(0, 0, 256, 0);
    jacketShade.addColorStop(0, 'rgba(0,0,0,0.22)');
    jacketShade.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    jacketShade.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = jacketShade;
    ctx.fillRect(0, 0, 256, 256);
    // Crisp white dress shirt center V
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(86, 0);
    ctx.lineTo(170, 0);
    ctx.lineTo(128, 138);
    ctx.closePath();
    ctx.fill();
    // Inner collar fold
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(92, 0); ctx.lineTo(128, 34); ctx.lineTo(116, 40); ctx.lineTo(86, 12); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(164, 0); ctx.lineTo(128, 34); ctx.lineTo(140, 40); ctx.lineTo(170, 12); ctx.closePath(); ctx.fill();
    // Silk tie with knot & gold tie bar
    const tieColor = accent || '#dc2626';
    ctx.fillStyle = tieColor;
    ctx.beginPath();
    ctx.moveTo(117, 14);
    ctx.lineTo(139, 14);
    ctx.lineTo(134, 38);
    ctx.lineTo(145, 118);
    ctx.lineTo(128, 144);
    ctx.lineTo(111, 118);
    ctx.lineTo(122, 38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(114, 80, 28, 5);
    // Sharp notched lapels
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.moveTo(58, 0); ctx.lineTo(88, 0); ctx.lineTo(128, 140); ctx.lineTo(86, 108); ctx.lineTo(96, 82); ctx.lineTo(66, 56); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(198, 0); ctx.lineTo(168, 0); ctx.lineTo(128, 140); ctx.lineTo(170, 108); ctx.lineTo(160, 82); ctx.lineTo(190, 56); ctx.closePath(); ctx.fill();
    // Center seam, stitching & metallic suit buttons
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(128, 140); ctx.lineTo(128, 256); ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    for (const by of [158, 198]) {
      ctx.beginPath(); ctx.arc(114, by, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Side jetted pockets
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(20, 186, 62, 12);
    ctx.fillRect(174, 186, 62, 12);
    // Breast pocket & crisp pocket square matching accent
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(166, 94); ctx.lineTo(206, 94); ctx.lineTo(194, 72); ctx.lineTo(182, 82); ctx.lineTo(174, 74); ctx.closePath(); ctx.fill();
    ctx.fillStyle = tieColor;
    ctx.fillRect(164, 93, 44, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(164, 96, 44, 10);
  } else if (pattern === 'tuxedo') {
    // Black-tie formal tuxedo with satin shawl lapels, bow tie & pleated white shirt
    ctx.fillStyle = primary || '#0f172a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(86, 0); ctx.lineTo(170, 0); ctx.lineTo(128, 142); ctx.closePath(); ctx.fill();
    // Pleats & black studs
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    for (const px of [106, 118, 138, 150]) {
      ctx.beginPath(); ctx.moveTo(px, 24); ctx.lineTo(px, 118); ctx.stroke();
    }
    ctx.fillStyle = '#111827';
    for (const sy of [66, 92, 116]) {
      ctx.beginPath(); ctx.arc(128, sy, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Satin bow tie
    const bowCol = accent || '#dc2626';
    ctx.fillStyle = bowCol;
    ctx.beginPath();
    ctx.moveTo(100, 14); ctx.lineTo(128, 28); ctx.lineTo(100, 42); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(156, 14); ctx.lineTo(128, 28); ctx.lineTo(156, 42); ctx.closePath(); ctx.fill();
    ctx.fillRect(122, 20, 12, 16);
    // Glossy shawl lapels
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.moveTo(60, 0); ctx.lineTo(86, 0); ctx.lineTo(128, 144); ctx.lineTo(96, 120); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(196, 0); ctx.lineTo(170, 0); ctx.lineTo(128, 144); ctx.lineTo(160, 120); ctx.closePath(); ctx.fill();
    // Cummerbund waist band
    ctx.fillStyle = bowCol;
    ctx.fillRect(0, 212, 256, 44);
    // Pocket square
    ctx.fillStyle = bowCol;
    ctx.beginPath(); ctx.moveTo(168, 92); ctx.lineTo(204, 92); ctx.lineTo(186, 72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.fillRect(166, 92, 40, 10);
  } else if (pattern === 'dress') {
    // Elegant evening / chic dress bodice with sweetheart neckline, waist sash & pleats
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    // Sweetheart sheen neckline
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(98, 22, 40, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(158, 22, 40, 0, Math.PI * 2); ctx.fill();
    // Soft drape folds
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = 28; x < 256; x += 48) {
      ctx.fillRect(x, 42, 12, 214);
    }
    // Satin waist ribbon / belt
    ctx.fillStyle = accent || '#fbbf24';
    ctx.fillRect(0, 198, 256, 28);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.7;
    ctx.fillRect(0, 198, 256, 4);
    ctx.globalAlpha = 1;
    // Center gem brooch
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(128, 212, 10, 0, Math.PI * 2); ctx.fill();
  } else if (pattern === 'wedding_dress') {
    // Ivory/white bridal lace corset bodice with pearl neckline & satin waist sash
    ctx.fillStyle = primary || '#fffdf7';
    ctx.fillRect(0, 0, 256, 256);
    // Soft satin sheen
    const sheen = ctx.createLinearGradient(0, 0, 256, 256);
    sheen.addColorStop(0, 'rgba(255,255,255,0.55)');
    sheen.addColorStop(0.5, 'rgba(226,232,240,0.22)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.4)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 256);
    // Delicate floral lace motif on chest
    ctx.strokeStyle = 'rgba(203,213,225,0.8)';
    ctx.lineWidth = 2.5;
    for (let x = 24; x < 240; x += 36) {
      for (let y = 34; y < 185; y += 36) {
        ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 18, y + 18, 6, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // Pearl collar arc
    ctx.fillStyle = '#f1f5f9';
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const px = 44 + t * 168;
      const py = 18 + Math.sin(t * Math.PI) * 28;
      ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
    }
    // Corset V seam lines
    ctx.strokeStyle = 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(92, 32); ctx.lineTo(106, 200); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(164, 32); ctx.lineTo(150, 200); ctx.stroke();
    // Waist satin sash + crystal clasp
    ctx.fillStyle = accent || '#e2e8f0';
    ctx.fillRect(0, 198, 256, 28);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(128, 212, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (pattern === 'traditional') {
    // Rich embroidered ceremonial boubou / kaftan with ornate gold collar V
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    const emb = accent || '#fbbf24';
    ctx.strokeStyle = emb;
    ctx.fillStyle = emb;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(64, 0); ctx.lineTo(128, 128); ctx.lineTo(192, 0);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeRect(112, 124, 32, 92);
    // Ornamental diamond embroidery pattern
    for (let y = 18; y < 236; y += 34) {
      ctx.fillRect(28, y, 16, 8);
      ctx.fillRect(212, y, 16, 8);
    }
    // Bottom embroidered trim band
    ctx.fillRect(0, 224, 256, 18);
  } else if (pattern === 'polo') {
    // Smart casual polo shirt with collar & 2-button placket
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = accent || '#f8fafc';
    ctx.fillRect(0, 0, 256, 22);
    ctx.fillRect(110, 0, 36, 98);
    ctx.fillStyle = '#0f172a';
    for (const by of [42, 74]) {
      ctx.beginPath(); ctx.arc(128, by, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = accent || '#f8fafc';
    ctx.fillRect(0, 236, 256, 12);
  } else if (pattern === 'tank') {
    // Sporty sleeveless tank top with center stripe
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = accent || '#f8fafc';
    ctx.fillRect(0, 0, 256, 14);
    ctx.fillRect(116, 48, 24, 152);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 0, 24, 82);
    ctx.fillRect(232, 0, 24, 82);
  } else if (pattern === 'blazer') {
    // Open smart-casual blazer over crisp inner t-shirt
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    // Inner tee column
    ctx.fillStyle = accent || '#f8fafc';
    ctx.fillRect(92, 0, 72, 256);
    // Soft collar curve
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath(); ctx.arc(128, 0, 34, 0, Math.PI); ctx.fill();
    // Blazer lapels
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(94, 0); ctx.lineTo(94, 136); ctx.lineTo(74, 92); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(192, 0); ctx.lineTo(162, 0); ctx.lineTo(162, 136); ctx.lineTo(182, 92); ctx.closePath(); ctx.fill();
    // Buttons & pocket flaps
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(76, 168, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(180, 168, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(22, 186, 56, 12);
    ctx.fillRect(178, 186, 56, 12);
  } else if (pattern === 'jacket') {
    // Zip-up bomber/leather jacket with silver zipper, ribbed hem & angled pockets
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    // Subtle leather/fabric sheen gradient
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.18)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    // Ribbed stand collar & waist hem
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(0, 0, 256, 20);
    ctx.fillRect(0, 224, 256, 32);
    // Central metallic zipper
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(121, 0, 14, 232);
    ctx.fillStyle = '#334155';
    for (let y = 6; y < 230; y += 12) {
      ctx.fillRect(124, y, 8, 4);
    }
    // Zipper pull tab
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(122, 34, 12, 22);
    // Angled side pockets with zips
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(32, 162); ctx.lineTo(82, 198); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(224, 162); ctx.lineTo(174, 198); ctx.stroke();
    // Accent chest stripe
    ctx.fillStyle = accent || '#f59e0b';
    ctx.fillRect(0, 68, 121, 14);
    ctx.fillRect(135, 68, 121, 14);
  } else if (pattern === 'coat') {
    // Classic double-breasted trench/winter coat with wide lapels & waist belt
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    // Deep collar & wide lapels
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.moveTo(76, 0); ctx.lineTo(180, 0); ctx.lineTo(128, 108); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(100, 0); ctx.lineTo(156, 0); ctx.lineTo(128, 56); ctx.closePath(); ctx.fill();
    // Double-breasted button grid
    ctx.fillStyle = '#1f2937';
    for (const by of [86, 128, 170]) {
      ctx.beginPath(); ctx.arc(98, by, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(158, by, 7.5, 0, Math.PI * 2); ctx.fill();
    }
    // Belted waist with gold buckle
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, 194, 256, 24);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.strokeRect(108, 196, 40, 20);
    // Center seam
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(128, 108); ctx.lineTo(128, 256); ctx.stroke();
  } else if (pattern === 'vest') {
    // Tailored waistcoat/gilet over crisp white shirt
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    // Waistcoat torso panels
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(84, 0);
    ctx.lineTo(128, 92);
    ctx.lineTo(172, 0);
    ctx.lineTo(228, 0);
    ctx.lineTo(240, 256);
    ctx.lineTo(16, 256);
    ctx.closePath();
    ctx.fill();
    // Tie underneath
    ctx.fillStyle = accent || '#1d4ed8';
    ctx.beginPath(); ctx.moveTo(116, 14); ctx.lineTo(140, 14); ctx.lineTo(136, 90); ctx.lineTo(128, 104); ctx.lineTo(120, 90); ctx.closePath(); ctx.fill();
    // Gold buttons & pocket chain
    ctx.fillStyle = '#fbbf24';
    for (const by of [118, 152, 186, 220]) {
      ctx.beginPath(); ctx.arc(128, by, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(251,191,36,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(128, 186); ctx.quadraticCurveTo(168, 214, 198, 188); ctx.stroke();
  } else if (pattern === 'hoodie') {
    // Cozy pullover hoodie with hood strings, kangaroo pocket & ribbed hem
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);
    // Collar hood rim
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.arc(128, 6, 48, 0, Math.PI); ctx.fill();
    // Drawstrings
    ctx.strokeStyle = accent || '#f8fafc';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(106, 26); ctx.lineTo(104, 102); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(150, 26); ctx.lineTo(152, 96); ctx.stroke();
    // Subtle chest emblem stripe
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(64, 114, 128, 16);
    // Kangaroo front pocket
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.moveTo(64, 158);
    ctx.lineTo(192, 158);
    ctx.lineTo(214, 224);
    ctx.lineTo(42, 224);
    ctx.closePath();
    ctx.fill();
    // Ribbed bottom cuff
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, 226, 256, 30);
  } else if (pattern === 'chef') {
    // White double-breasted baker/chef jacket (matching reference!)
    ctx.fillStyle = '#faf8f5';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle mandarin collar
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, 256, 26);
    // Double-breasted flap seam
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(108, 26); ctx.lineTo(108, 256); ctx.stroke();
    // Two columns of dark chef buttons
    ctx.fillStyle = '#18181b';
    for (const by of [64, 108, 152, 196]) {
      ctx.beginPath(); ctx.arc(82, by, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(174, by, 7.5, 0, Math.PI * 2); ctx.fill();
    }
    // Red/accent neckerchief & waist apron edge
    ctx.fillStyle = accent || '#dc2626';
    ctx.beginPath(); ctx.moveTo(78, 10); ctx.lineTo(178, 10); ctx.lineTo(128, 48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = primary && primary.toLowerCase() !== '#ffffff' ? '#334155' : '#475569';
    ctx.fillRect(0, 222, 256, 34);
  } else if (pattern === 'mayor') {
    // Official mayor jacket with crisp shirt AND diagonal French tricolor sash!
    ctx.fillStyle = primary || '#eab308';
    ctx.fillRect(0, 0, 256, 256);
    // Center zip/seam
    ctx.fillStyle = '#f8fafc';
    for (let y = 16; y < 256; y += 22) {
      ctx.fillRect(122, y, 12, 12);
    }
    // Diagonal tricolor sash (bleu-blanc-rouge)
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(-0.78);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(-190, -24, 380, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-190, -8, 380, 16);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-190, 8, 380, 16);
    ctx.restore();
    // Gold medal badge on sash bottom
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(196, 198, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (pattern === 'royal') {
    // Royal king tunic with vertical gold trims & crown emblem (exact TikTok palace reference!)
    ctx.fillStyle = primary || '#7e22ce';
    ctx.fillRect(0, 0, 256, 256);
    // Vertical gold trim stripes
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(58, 0, 16, 256);
    ctx.fillRect(182, 0, 16, 256);
    ctx.fillRect(122, 0, 12, 256);
    // White ermine collar band at top
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 38);
    ctx.fillStyle = '#18181b';
    for (let x = 22; x < 256; x += 36) {
      ctx.beginPath(); ctx.arc(x, 19, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    // Gold crown emblem on chest
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(146, 122);
    ctx.lineTo(146, 86);
    ctx.lineTo(162, 102);
    ctx.lineTo(176, 82);
    ctx.lineTo(190, 102);
    ctx.lineTo(206, 86);
    ctx.lineTo(206, 122);
    ctx.closePath();
    ctx.fill();
    // Jeweled waist belt
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 214, 256, 24);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(114, 218, 28, 16);
  } else if (pattern === 'uniform') {
    // Structured police / security uniform shirt with badge star, pockets & tie
    ctx.fillStyle = primary || '#1e3a8a';
    ctx.fillRect(0, 0, 256, 256);
    // Shoulder epaulette bars
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 68, 24);
    ctx.fillRect(188, 0, 68, 24);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(18, 6, 32, 10);
    ctx.fillRect(206, 6, 32, 10);
    // Dark tie
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.moveTo(116, 0); ctx.lineTo(140, 0); ctx.lineTo(136, 134); ctx.lineTo(128, 152); ctx.lineTo(120, 134); ctx.closePath(); ctx.fill();
    // Chest pockets with flaps
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(28, 92, 68, 56);
    ctx.fillRect(160, 92, 68, 56);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(26, 86, 72, 18);
    ctx.fillRect(158, 86, 72, 18);
    // Gold badge emblem on left chest
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(194, 62, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(194, 62, 7, 0, Math.PI * 2); ctx.fill();
    // Duty belt
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 218, 256, 38);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(108, 224, 40, 26);
  } else {
    // Solid with subtle fabric weave & collar highlight
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 0; y < 256; y += 8) {
      ctx.fillRect(0, y, 256, 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 232, 256, 24);
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export interface FaceTraitProfile {
  irisCore: string;
  irisMid: string;
  irisOuter: string;
  browColor: string;
  browThickness: number;
  browArch: number;
  eyeScaleX: number;
  eyeScaleY: number;
  lashWeight: number;
  lipUpper: string;
  lipLower: string;
  lipFullness: number;
  blushAlpha: number;
  facialDetail: 'none' | 'freckles' | 'beauty_mark' | 'stubble' | 'beard_trim' | 'mustache';
  facialHairColor: string;
}

export function createFaceTexture(
  skinColor: string,
  expression: ExpressionType,
  blinking: boolean,
  maxAnisotropy: number,
  transparentBg = false,
  includeMouth = true,
  traits?: FaceTraitProfile,
  includeEyes = true
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  if (transparentBg) {
    ctx.clearRect(0, 0, 512, 512);
  } else {
    ctx.fillStyle = skinColor;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Soft healthy radial cheek blush (varied subtly per character)
  const blushAlpha = traits?.blushAlpha ?? 0.24;
  for (const cx of [122, 390]) {
    const blush = ctx.createRadialGradient(cx, 312, 8, cx, 312, 68);
    blush.addColorStop(0, `rgba(225, 100, 112, ${blushAlpha})`);
    blush.addColorStop(0.55, `rgba(225, 110, 118, ${blushAlpha * 0.42})`);
    blush.addColorStop(1, 'rgba(225, 110, 118, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(cx, 312, 68, 44, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional subtle facial identity details (freckles, beauty mark, stubble, beard, mustache)
  if (traits?.facialDetail === 'freckles') {
    ctx.fillStyle = 'rgba(110, 62, 36, 0.34)';
    const pts = [
      [130, 294], [148, 286], [162, 298], [138, 308], [176, 292],
      [338, 292], [354, 298], [368, 286], [382, 295], [372, 308],
      [238, 286], [272, 288], [254, 294],
    ];
    for (const [fx, fy] of pts) {
      ctx.beginPath();
      ctx.arc(fx, fy, 2.8 + ((fx + fy) % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (traits?.facialDetail === 'beauty_mark') {
    ctx.fillStyle = 'rgba(42, 24, 18, 0.78)';
    ctx.beginPath();
    ctx.arc(332, 326, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (traits?.facialDetail === 'stubble') {
    ctx.fillStyle = traits.facialHairColor;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.ellipse(256, 404, 108, 72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.42;
    for (let i = 0; i < 240; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = Math.sqrt((i % 120) / 120);
      const px = 256 + Math.cos(ang) * rad * 98;
      const py = 408 + Math.sin(ang) * rad * 62;
      if (Math.hypot(px - 256, py - 368) < 52) continue;
      ctx.fillRect(px, py, 2.2, 3.2);
    }
    ctx.globalAlpha = 1;
  } else if (traits?.facialDetail === 'beard_trim') {
    const fCol = traits.facialHairColor;
    const bGrad = ctx.createLinearGradient(256, 336, 256, 488);
    bGrad.addColorStop(0, fCol);
    bGrad.addColorStop(1, '#120d0a');
    ctx.fillStyle = bGrad;
    ctx.globalAlpha = 0.88;
    // Sculpted jaw-hugging short beard
    ctx.beginPath();
    ctx.moveTo(132, 314);
    ctx.quadraticCurveTo(138, 466, 256, 482);
    ctx.quadraticCurveTo(374, 466, 380, 314);
    ctx.quadraticCurveTo(352, 392, 316, 412);
    ctx.quadraticCurveTo(256, 424, 196, 412);
    ctx.quadraticCurveTo(160, 392, 132, 314);
    ctx.closePath();
    ctx.fill();
    // Neat mustache arch
    ctx.beginPath();
    ctx.moveTo(192, 344);
    ctx.quadraticCurveTo(232, 322, 256, 332);
    ctx.quadraticCurveTo(280, 322, 320, 344);
    ctx.quadraticCurveTo(282, 349, 256, 344);
    ctx.quadraticCurveTo(230, 349, 192, 344);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (traits?.facialDetail === 'mustache') {
    ctx.fillStyle = traits.facialHairColor;
    ctx.beginPath();
    ctx.moveTo(186, 344);
    ctx.quadraticCurveTo(226, 318, 256, 330);
    ctx.quadraticCurveTo(286, 318, 326, 344);
    ctx.quadraticCurveTo(286, 354, 256, 344);
    ctx.quadraticCurveTo(226, 354, 186, 344);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle nose bridge & nostril soft shading (complements 3D sculpted nose)
  const noseShade = ctx.createLinearGradient(236, 230, 276, 230);
  noseShade.addColorStop(0, 'rgba(0,0,0,0)');
  noseShade.addColorStop(0.28, 'rgba(55,22,12,0.08)');
  noseShade.addColorStop(0.5, 'rgba(255,244,230,0.08)');
  noseShade.addColorStop(0.72, 'rgba(55,22,12,0.08)');
  noseShade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = noseShade;
  ctx.fillRect(236, 224, 40, 86);

  // Delicate philtrum dimple below nose
  const phil = ctx.createLinearGradient(256, 308, 256, 344);
  phil.addColorStop(0, 'rgba(60,24,14,0.12)');
  phil.addColorStop(1, 'rgba(60,24,14,0)');
  ctx.fillStyle = phil;
  ctx.beginPath();
  ctx.ellipse(256, 326, 12, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawHeart = (cx: number, cy: number, size: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#3b0714';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy + size * 0.72);
    ctx.bezierCurveTo(cx - size * 1.1, cy + size * 0.1, cx - size * 1.0, cy - size * 0.85, cx, cy - size * 0.28);
    ctx.bezierCurveTo(cx + size * 1.0, cy - size * 0.85, cx + size * 1.1, cy + size * 0.1, cx, cy + size * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(cx - size * 0.34, cy - size * 0.26, size * 0.18, size * 0.11, -0.5, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawStar = (cx: number, cy: number, r: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : r * 0.42;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  };

  // Expressive sculpted almond human eye with radial iris, limbal ring, lashes & double catchlights
  const drawEye = (cx: number, cy: number, isLeft: boolean) => {
    const dir = isLeft ? -1 : 1;

    // Soft upper eyelid crease shadow
    ctx.strokeStyle = 'rgba(48, 22, 14, 0.24)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 42, cy - 32);
    ctx.quadraticCurveTo(cx, cy - 52, cx + 42, cy - 30);
    ctx.stroke();

    if (blinking || expression === 'sleepy') {
      ctx.strokeStyle = '#1d120c';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 38, cy + 4);
      ctx.quadraticCurveTo(cx, cy + 20, cx + 38, cy + 4);
      ctx.stroke();
      // Subtle lower lash flick
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx + dir * 32, cy + 7);
      ctx.lineTo(cx + dir * 44, cy + 12);
      ctx.stroke();
      return;
    }

    if (expression === 'laugh') {
      ctx.strokeStyle = '#1d120c';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 36, cy + 10);
      ctx.quadraticCurveTo(cx, cy - 22, cx + 36, cy + 10);
      ctx.stroke();
      return;
    }

    if (expression === 'cry') {
      ctx.strokeStyle = '#1d120c';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(cx - 32, cy - 12);
        ctx.quadraticCurveTo(cx + 12, cy + 4, cx + 24, cy + 8);
        ctx.lineTo(cx - 32, cy + 24);
      } else {
        ctx.moveTo(cx + 32, cy - 12);
        ctx.quadraticCurveTo(cx - 12, cy + 4, cx - 24, cy + 8);
        ctx.lineTo(cx + 32, cy + 24);
      }
      ctx.stroke();
      // Translucent glistening tears
      const tearGrad = ctx.createLinearGradient(cx, cy + 20, cx, cy + 115);
      tearGrad.addColorStop(0, 'rgba(125,211,252,0.82)');
      tearGrad.addColorStop(1, 'rgba(56,189,248,0.4)');
      ctx.fillStyle = tearGrad;
      ctx.beginPath();
      ctx.ellipse(cx + dir * 8, cy + 68, 12, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (expression === 'love') {
      drawHeart(cx, cy, 34, '#e11d48');
      return;
    }

    if (expression === 'dizzy') {
      ctx.strokeStyle = '#1d120c';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 26, cy - 22);
      ctx.lineTo(cx + 26, cy + 22);
      ctx.moveTo(cx + 26, cy - 22);
      ctx.lineTo(cx - 26, cy + 22);
      ctx.stroke();
      return;
    }

    if (expression === 'cool' && !isLeft) {
      ctx.strokeStyle = '#1d120c';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 34, cy + 8);
      ctx.quadraticCurveTo(cx, cy - 16, cx + 34, cy + 8);
      ctx.stroke();
      return;
    }

    const wide = expression === 'shocked' || expression === 'scared' || expression === 'excited';
    const ex = traits?.eyeScaleX ?? 1;
    const ey = traits?.eyeScaleY ?? 1;
    const rx = (wide ? 44 : 42) * ex;
    const ry = (wide ? 36 : expression === 'angry' ? 25 : 29) * ey;

    // Clipped almond sclera path
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy + 3);
    ctx.bezierCurveTo(cx - rx * 0.65, cy - ry * 1.18, cx + rx * 0.65, cy - ry * 1.18, cx + rx, cy + 3);
    ctx.bezierCurveTo(cx + rx * 0.62, cy + ry * 0.96, cx - rx * 0.62, cy + ry * 0.96, cx - rx, cy + 3);
    ctx.closePath();

    // Sclera with realistic warm off-white shading & subtle upper eyelid AO
    const scleraGrad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
    scleraGrad.addColorStop(0, '#cfd4de');
    scleraGrad.addColorStop(0.24, '#f5f5f7');
    scleraGrad.addColorStop(0.85, '#fafaf9');
    scleraGrad.addColorStop(1, '#e5d8d5');
    ctx.fillStyle = scleraGrad;
    ctx.fill();
    ctx.clip();

    // Inner pink tear duct corner
    ctx.fillStyle = 'rgba(215, 118, 120, 0.52)';
    ctx.beginPath();
    ctx.arc(cx - dir * (rx - 4), cy + 3, 9, 0, Math.PI * 2);
    ctx.fill();

    if (expression === 'excited') {
      drawStar(cx, cy + 1, 22, '#f59e0b');
    } else {
      const gazeX = expression === 'thinking' ? cx + 10 : cx;
      const gazeY = expression === 'thinking' ? cy - 6 : wide ? cy : cy + 1;
      const irisR = expression === 'scared' ? 18 : expression === 'shocked' ? 20 : 23;

      // Dark limbal outer ring
      ctx.fillStyle = '#1b1109';
      ctx.beginPath();
      ctx.arc(gazeX, gazeY, irisR + 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Rich per-character radial iris gradient
      const irisGrad = ctx.createRadialGradient(gazeX, gazeY + 3, 3, gazeX, gazeY, irisR);
      irisGrad.addColorStop(0, '#120b07');
      irisGrad.addColorStop(0.36, traits?.irisCore ?? '#5a3319');
      irisGrad.addColorStop(0.76, traits?.irisMid ?? '#7a4622');
      irisGrad.addColorStop(1, traits?.irisOuter ?? '#26150b');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(gazeX, gazeY, irisR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle radial iris fibers
      ctx.strokeStyle = 'rgba(245, 185, 115, 0.22)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(gazeX + Math.cos(a) * (irisR * 0.44), gazeY + Math.sin(a) * (irisR * 0.44));
        ctx.lineTo(gazeX + Math.cos(a) * (irisR * 0.9), gazeY + Math.sin(a) * (irisR * 0.9));
        ctx.stroke();
      }

      // Crisp black pupil
      const pupilR = expression === 'scared' ? 7 : expression === 'shocked' ? 8.5 : 11;
      ctx.fillStyle = '#09070a';
      ctx.beginPath();
      ctx.arc(gazeX, gazeY, pupilR, 0, Math.PI * 2);
      ctx.fill();

      // Realistic glossy double catchlights
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.ellipse(gazeX - 7, gazeY - 8, 6.2, 4.6, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.arc(gazeX + 6.5, gazeY + 7, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft cast shadow under upper eyelid
    const lidShadow = ctx.createLinearGradient(cx, cy - ry, cx, cy - ry + 18);
    lidShadow.addColorStop(0, 'rgba(25,14,10,0.34)');
    lidShadow.addColorStop(1, 'rgba(25,14,10,0)');
    ctx.fillStyle = lidShadow;
    ctx.fillRect(cx - rx - 4, cy - ry - 4, rx * 2 + 8, 22);
    ctx.restore();

    // Thick dark upper lash line & wing (weighted per character)
    const lashW = traits?.lashWeight ?? 1.0;
    ctx.strokeStyle = '#18100c';
    ctx.lineWidth = 8.2 * lashW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - rx - 1, cy + 2);
    ctx.bezierCurveTo(cx - rx * 0.65, cy - ry * 1.18, cx + rx * 0.65, cy - ry * 1.18, cx + rx + 1, cy + 2);
    ctx.stroke();
    // Subtle outer corner lash flick
    ctx.lineWidth = 4.6 * lashW;
    ctx.beginPath();
    ctx.moveTo(cx + dir * (rx - 2), cy - 1);
    ctx.quadraticCurveTo(cx + dir * (rx + 8), cy - 6, cx + dir * (rx + 12 * lashW), cy - 10 * lashW);
    ctx.stroke();

    // Delicate soft lower lash rim
    ctx.strokeStyle = 'rgba(42, 22, 16, 0.36)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.88, cy + 6);
    ctx.bezierCurveTo(cx - rx * 0.45, cy + ry * 0.94, cx + rx * 0.45, cy + ry * 0.94, cx + rx * 0.88, cy + 6);
    ctx.stroke();

    if (expression === 'sad' && !isLeft) {
      ctx.fillStyle = 'rgba(125,211,252,0.88)';
      ctx.beginPath();
      ctx.ellipse(cx + 22, cy + 44, 8, 12, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (includeEyes) {
    drawEye(172, 232, true);
    drawEye(340, 232, false);

    // Feathered realistic arched eyebrows (unique thickness, arch & tint per character)
    const browCol = traits?.browColor ?? '#1d140e';
    const browThick = traits?.browThickness ?? 1.0;
    const browArch = traits?.browArch ?? 0;
    const drawBrow = (x1: number, y1: number, cx: number, cy: number, x2: number, y2: number) => {
      ctx.strokeStyle = browCol;
      ctx.lineCap = 'round';
      for (let s = 0; s < 14; s++) {
        const t = s / 13;
        const it = 1 - t;
        const px = it * it * x1 + 2 * it * t * cx + t * t * x2;
        const py = it * it * y1 + 2 * it * t * (cy - browArch) + t * t * y2;
        const thickness = ((1 - Math.abs(t - 0.38) * 1.1) * 10 + 3) * browThick;
        ctx.lineWidth = Math.max(2, thickness);
        ctx.beginPath();
        ctx.moveTo(px - 2, py + 2);
        ctx.lineTo(px + 2, py - 2);
        ctx.stroke();
      }
    };

    if (expression === 'angry') {
      drawBrow(116, 152, 168, 168, 218, 188);
      drawBrow(396, 152, 344, 168, 294, 188);
    } else if (expression === 'sad' || expression === 'cry' || expression === 'scared') {
      drawBrow(122, 184, 168, 166, 218, 150);
      drawBrow(390, 184, 344, 166, 294, 150);
    } else if (expression === 'shocked' || expression === 'excited') {
      drawBrow(118, 162, 170, 134, 222, 158);
      drawBrow(394, 162, 342, 134, 290, 158);
    } else if (expression === 'thinking') {
      drawBrow(120, 176, 168, 172, 218, 174);
      drawBrow(294, 164, 344, 136, 396, 164);
    } else {
      drawBrow(118, 174, 168, 152, 220, 168);
      drawBrow(394, 174, 344, 152, 292, 168);
    }
  } else {
    // When real 3D glossy eyeballs & 3D brows are used, keep soft expressive tear drop if crying/sad
    if (expression === 'sad' || expression === 'cry') {
      ctx.fillStyle = 'rgba(125,211,252,0.88)';
      ctx.beginPath();
      ctx.ellipse(362, 282, 9, 14, 0.14, 0, Math.PI * 2);
      ctx.fill();
      if (expression === 'cry') {
        ctx.beginPath();
        ctx.ellipse(150, 282, 9, 14, -0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Natural sculpted mouth (omitted when separate viseme decal layer drives live lip-sync)
  if (includeMouth) {
    drawRealisticMouthOnCtx(
      ctx,
      expression === 'laugh'
        ? 'shout'
        : expression === 'happy' || expression === 'love' || expression === 'excited'
        ? 'smile_talk'
        : expression === 'shocked' || expression === 'sleepy'
        ? 'round_o'
        : expression === 'talk'
        ? 'mid'
        : expression === 'angry' || expression === 'sad' || expression === 'cry'
        ? 'closed_m'
        : 'rest',
      expression === 'angry' || expression === 'sad' || expression === 'cry' ? -1 : 1,
      traits
    );
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function drawRealisticMouthOnCtx(
  ctx: CanvasRenderingContext2D,
  viseme: MouthViseme,
  moodSign = 1,
  traits?: FaceTraitProfile
) {
  const mx = 256;
  const my = 368;
  const lipUpper = traits?.lipUpper ?? '#9e4749';
  const lipLower = traits?.lipLower ?? '#b65b5e';
  const lipShade = '#5e2326';
  const cavityDark = '#2d0b0d';
  const lf = traits?.lipFullness ?? 1.0;

  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(0.94 + lf * 0.08, lf);
  ctx.translate(-mx, -my);

  const drawLipHighlights = (width: number, lowerY: number) => {
    // Soft glossy reflection on lower lip
    const hGrad = ctx.createRadialGradient(mx, lowerY, 2, mx, lowerY, width * 0.42);
    hGrad.addColorStop(0, 'rgba(255,220,224,0.48)');
    hGrad.addColorStop(1, 'rgba(255,220,224,0)');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.ellipse(mx, lowerY, width * 0.42, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawCavity = (rx: number, ry: number, yOff = 0, teeth = true, tongue = true) => {
    const cy = my + yOff;
    // Outer fuller lips silhouette
    ctx.fillStyle = lipUpper;
    ctx.beginPath();
    ctx.moveTo(mx - rx - 14, cy);
    ctx.bezierCurveTo(mx - rx * 0.65, cy - ry - 18, mx - 12, cy - ry - 20, mx, cy - ry - 11);
    ctx.bezierCurveTo(mx + 12, cy - ry - 20, mx + rx * 0.65, cy - ry - 18, mx + rx + 14, cy);
    ctx.bezierCurveTo(mx + rx * 0.5, cy + ry + 18, mx - rx * 0.5, cy + ry + 18, mx - rx - 14, cy);
    ctx.closePath();
    ctx.fill();

    // Lower lip warmer plump tone
    ctx.fillStyle = lipLower;
    ctx.beginPath();
    ctx.moveTo(mx - rx - 12, cy + 2);
    ctx.bezierCurveTo(mx - rx * 0.5, cy + ry + 26, mx + rx * 0.5, cy + ry + 26, mx + rx + 12, cy + 2);
    ctx.bezierCurveTo(mx + rx * 0.5, cy + ry + 4, mx - rx * 0.5, cy + ry + 4, mx - rx - 12, cy + 2);
    ctx.closePath();
    ctx.fill();

    // Shaded mouth opening
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(mx - rx, cy);
    ctx.bezierCurveTo(mx - rx * 0.55, cy - ry * 0.95, mx + rx * 0.55, cy - ry * 0.95, mx + rx, cy);
    ctx.bezierCurveTo(mx + rx * 0.55, cy + ry * 1.15, mx - rx * 0.55, cy + ry * 1.15, mx - rx, cy);
    ctx.closePath();
    ctx.fillStyle = cavityDark;
    ctx.fill();
    ctx.clip();

    if (tongue) {
      const tGrad = ctx.createRadialGradient(mx, cy + ry * 0.85, 4, mx, cy + ry * 0.72, rx * 0.72);
      tGrad.addColorStop(0, '#ec7c88');
      tGrad.addColorStop(1, '#9d3b49');
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.ellipse(mx, cy + ry * 0.78, rx * 0.66, Math.max(10, ry * 0.66), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (teeth) {
      // Natural curved ivory upper teeth arch
      const tGrad = ctx.createLinearGradient(mx - rx, cy - ry, mx + rx, cy - ry);
      tGrad.addColorStop(0, '#d6d2cc');
      tGrad.addColorStop(0.5, '#fcfbf8');
      tGrad.addColorStop(1, '#d6d2cc');
      ctx.fillStyle = tGrad;
      const th = Math.max(9, Math.min(18, ry * 0.52));
      ctx.beginPath();
      ctx.moveTo(mx - rx * 0.82, cy - ry);
      ctx.lineTo(mx + rx * 0.82, cy - ry);
      ctx.lineTo(mx + rx * 0.72, cy - ry + th);
      ctx.quadraticCurveTo(mx, cy - ry + th + 4, mx - rx * 0.72, cy - ry + th);
      ctx.closePath();
      ctx.fill();
      // Subtle tooth separations
      ctx.strokeStyle = 'rgba(130, 120, 112, 0.25)';
      ctx.lineWidth = 1.4;
      for (let i = -2; i <= 2; i++) {
        const tx = mx + i * (rx * 0.28);
        ctx.beginPath();
        ctx.moveTo(tx, cy - ry);
        ctx.lineTo(tx, cy - ry + th + 1);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Inner lip contour shadow
    ctx.strokeStyle = lipShade;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(mx - rx - 8, cy);
    ctx.quadraticCurveTo(mx, cy - ry * 0.85, mx + rx + 8, cy);
    ctx.stroke();

    drawLipHighlights(rx + 10, cy + ry + 11);
  };

  if (viseme === 'rest') {
    const curve = moodSign >= 0 ? 10 : -11;
    // Upper lip Cupid's bow
    ctx.fillStyle = lipUpper;
    ctx.beginPath();
    ctx.moveTo(mx - 52, my);
    ctx.bezierCurveTo(mx - 28, my - 15, mx - 10, my - 16, mx, my - 9);
    ctx.bezierCurveTo(mx + 10, my - 16, mx + 28, my - 15, mx + 52, my);
    ctx.quadraticCurveTo(mx, my + curve * 0.9, mx - 52, my);
    ctx.closePath();
    ctx.fill();
    // Lower lip
    ctx.fillStyle = lipLower;
    ctx.beginPath();
    ctx.moveTo(mx - 48, my + 2);
    ctx.quadraticCurveTo(mx, my + curve * 0.9, mx + 48, my + 2);
    ctx.bezierCurveTo(mx + 26, my + 24 + curve * 0.4, mx - 26, my + 24 + curve * 0.4, mx - 48, my + 2);
    ctx.closePath();
    ctx.fill();
    // Crisp lip seam
    ctx.strokeStyle = lipShade;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx - 52, my + 1);
    ctx.quadraticCurveTo(mx, my + curve, mx + 52, my + 1);
    ctx.stroke();
    drawLipHighlights(42, my + 13 + curve * 0.3);
  } else if (viseme === 'closed_m') {
    ctx.fillStyle = lipUpper;
    ctx.beginPath();
    ctx.moveTo(mx - 48, my + 2);
    ctx.quadraticCurveTo(mx, my - 13, mx + 48, my + 2);
    ctx.quadraticCurveTo(mx, my + 1, mx - 48, my + 2);
    ctx.fill();
    ctx.fillStyle = lipLower;
    ctx.beginPath();
    ctx.moveTo(mx - 46, my + 3);
    ctx.quadraticCurveTo(mx, my + 21, mx + 46, my + 3);
    ctx.fill();
    ctx.strokeStyle = lipShade;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx - 48, my + 2);
    ctx.quadraticCurveTo(mx, my - 1, mx + 48, my + 2);
    ctx.stroke();
    drawLipHighlights(36, my + 11);
  } else if (viseme === 'slight') {
    drawCavity(36, 12, 0, true, false);
  } else if (viseme === 'mid') {
    drawCavity(44, 21, 1, true, true);
  } else if (viseme === 'wide_a') {
    drawCavity(50, 34, 3, true, true);
  } else if (viseme === 'round_o') {
    drawCavity(29, 30, 2, false, true);
  } else if (viseme === 'teeth_f') {
    drawCavity(52, 16, 0, true, false);
  } else if (viseme === 'smile_talk') {
    drawCavity(58, 25, -2, true, true);
  } else if (viseme === 'shout') {
    drawCavity(60, 38, 2, true, true);
  }
  ctx.restore();
}

export function createMouthVisemeTexture(
  viseme: MouthViseme,
  maxAnisotropy: number,
  traits?: FaceTraitProfile
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);
  drawRealisticMouthOnCtx(ctx, viseme, 1, traits);
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createAwningTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  const stripes = 8;
  const w = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * w, 0, w + 1, 128);
  }
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createSignTexture(
  label: string,
  bg: string,
  fg: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 108);
  ctx.fillStyle = fg;
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createTileFloorTexture(
  colorA: string,
  colorB: string,
  groutColor: string,
  cells: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  const step = size / cells;
  ctx.fillStyle = groutColor;
  ctx.fillRect(0, 0, size, size);
  const gap = Math.max(2, Math.round(step * 0.03));
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(x * step + gap, y * step + gap, step - gap * 2, step - gap * 2);
      // Subtle glossy corner highlight
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x * step + gap, y * step + gap, (step - gap * 2) * 0.5, (step - gap * 2) * 0.25);
    }
  }
  return finalizeColorTexture(canvas, maxAnisotropy, repeatX, repeatY);
}

export function createWoodFloorTexture(
  baseColor: string,
  grainColor: string,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);
  const planks = 8;
  const ph = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = (i % 3 - 1) * 8;
    ctx.fillStyle = shade === 0 ? baseColor : shade > 0 ? 'rgba(255,245,220,0.08)' : 'rgba(60,30,10,0.08)';
    ctx.fillRect(0, i * ph, 512, ph);
    // Plank seam
    ctx.fillStyle = 'rgba(40,20,8,0.35)';
    ctx.fillRect(0, i * ph, 512, 2);
    const stagger = (i * 193) % 440;
    ctx.fillRect(stagger, i * ph, 2, ph);
    // Wood grain streaks
    ctx.strokeStyle = grainColor;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    for (let g = 0; g < 6; g++) {
      const gy = i * ph + 8 + g * ((ph - 16) / 6);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(160, gy + ((i + g) % 2 === 0 ? 5 : -5), 340, gy - ((i + g) % 2 === 0 ? 4 : -4), 512, gy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  return finalizeColorTexture(canvas, maxAnisotropy, repeatX, repeatY);
}

export function createAshlarStoneTexture(
  baseColor: string,
  mortarColor: string,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = mortarColor;
  ctx.fillRect(0, 0, 512, 512);
  const rows = 8;
  const cols = 4;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw / 2;
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset + 3;
      const by = r * rh + 3;
      ctx.fillStyle = baseColor;
      ctx.fillRect(bx, by, cw - 6, rh - 6);
      const tint = ((r * 7 + c * 13) % 5) - 2;
      ctx.fillStyle = tint > 0 ? 'rgba(255,255,255,0.06)' : tint < 0 ? 'rgba(90,75,55,0.07)' : 'transparent';
      ctx.fillRect(bx, by, cw - 6, rh - 6);
      // subtle speckles
      ctx.fillStyle = 'rgba(110,95,75,0.1)';
      ctx.fillRect(bx + ((r * 37) % 80), by + ((c * 19 + 40) % 40), 4, 3);
    }
  }
  return finalizeColorTexture(canvas, maxAnisotropy, repeatX, repeatY);
}

export function createBrickTexture(
  brickColor: string,
  mortarColor: string,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = mortarColor;
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cw / 2;
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = brickColor;
      ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      ctx.fillStyle = (r + c) % 3 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  return finalizeColorTexture(canvas, maxAnisotropy, repeatX, repeatY);
}

export function createMarbleTexture(
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f8f7f3';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle diagonal veining
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(180,160,120,0.22)' : 'rgba(148,163,184,0.18)';
    ctx.lineWidth = i % 4 === 0 ? 3.5 : 1.5;
    ctx.beginPath();
    const sy = (i * 47) % 512;
    ctx.moveTo(0, sy);
    ctx.bezierCurveTo(150, sy + ((i % 2) * 70 - 35), 340, sy - ((i % 3) * 40 - 40), 512, (sy + 95) % 512);
    ctx.stroke();
  }
  // Slab seams
  ctx.strokeStyle = 'rgba(198,179,134,0.35)';
  ctx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
  }
  return finalizeColorTexture(canvas, maxAnisotropy, repeatX, repeatY);
}

export function createChalkboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 384);
  const grad = ctx.createLinearGradient(0, 0, 1024, 384);
  grad.addColorStop(0, '#14472c');
  grad.addColorStop(0.5, '#195434');
  grad.addColorStop(1, '#123f27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 384);

  // Subtle dusty eraser clouds
  for (let i = 0; i < 40; i++) {
    const cx = (i * 173 + 50) % 1024;
    const cy = (i * 97 + 40) % 384;
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 48 + (i % 5) * 14, 24 + (i % 3) * 10, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint ruled guide lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let y = 78; y < 340; y += 52) {
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(992, y);
    ctx.stroke();
  }

  // Chalk notes (French school aesthetic!)
  ctx.fillStyle = 'rgba(248,250,252,0.92)';
  ctx.font = 'bold 46px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LEÇON DU JOUR : HISTOIRE & MATHS', 512, 62);
  ctx.strokeStyle = 'rgba(253,224,71,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(148, 76);
  ctx.lineTo(876, 76);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(248,250,252,0.88)';
  ctx.fillText('1) 12 × 4 = 48', 58, 138);
  ctx.fillText('2) 25 + 75 = 100', 58, 198);
  ctx.fillStyle = 'rgba(253,224,71,0.9)';
  ctx.fillText('Règle : Toujours être attentif !', 58, 272);
  ctx.fillStyle = 'rgba(186,230,253,0.85)';
  ctx.font = 'bold 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Devoir pour lundi : Chapitre 3', 58, 330);

  // Simple triangle geometry diagram on right
  ctx.strokeStyle = 'rgba(248,250,252,0.82)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(740, 290);
  ctx.lineTo(910, 290);
  ctx.lineTo(740, 145);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeRect(740, 266, 24, 24);
  ctx.fillStyle = 'rgba(248,250,252,0.82)';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('A', 716, 148);
  ctx.fillText('B', 716, 304);
  ctx.fillText('C', 922, 304);
  ctx.fillText('a² + b² = c²', 748, 344);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createClockTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = i % 3 === 0 ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
    ctx.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    ctx.stroke();
  }
  // Hour & minute hands (10:10)
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(86, 98);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(182, 92);
  ctx.stroke();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(128, 128, 8, 0, Math.PI * 2);
  ctx.fill();
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createPosterTexture(
  title: string,
  accent: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 320);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 306);
  ctx.fillStyle = accent;
  ctx.fillRect(20, 20, 216, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 48);
  // Stylized world map / chart blobs
  const blobs = [
    [70, 145, 34, 24, '#22c55e'],
    [155, 138, 46, 32, '#16a34a'],
    [118, 205, 28, 36, '#eab308'],
    [192, 232, 24, 18, '#f97316'],
    [68, 224, 22, 28, '#0ea5e9'],
  ] as const;
  for (const [bx, by, rx, ry, col] of blobs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#334155';
  ctx.fillRect(34, 276, 188, 12);
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createMenuBoardTexture(
  title: string,
  lines: string[],
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 56);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 26px sans-serif';
  ctx.textAlign = 'left';
  lines.forEach((line, i) => {
    ctx.fillText(line, 44, 110 + i * 44);
  });
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createBarberPoleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 256);
  ctx.lineWidth = 22;
  for (let i = -2; i < 6; i++) {
    ctx.strokeStyle = i % 2 === 0 ? '#ef4444' : '#2563eb';
    ctx.beginPath();
    ctx.moveTo(-20, i * 64);
    ctx.lineTo(148, i * 64 + 128);
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, maxAnisotropy, 1, 1);
}

/** Realistic deeply fissured tree bark albedo texture (procedural, zero 404). */
export function createBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#4e3524';
  ctx.fillRect(0, 0, 256, 512);

  // Vertical fibrous bark ridges with sunlit crests & deep dark furrows
  for (let i = 0; i < 68; i++) {
    const x = (i * 19 + ((i * 7) % 13)) % 256;
    const w = 6 + (i % 10);
    const shade = i % 3 === 0 ? '#322014' : i % 3 === 1 ? '#61422c' : '#735036';
    ctx.fillStyle = shade;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + ((i % 2 === 0 ? 1 : -1) * 9), 170, x - ((i % 3 === 0 ? 1 : -1) * 7), 340, x, 512);
    ctx.lineTo(x + w, 512);
    ctx.bezierCurveTo(x + w - 6, 340, x + w + 8, 170, x + w, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle horizontal bark cracks & knots
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#24150c';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    const y = (i * 37) % 512;
    const x = (i * 83) % 210;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 18 + (i % 24), y + ((i % 2 === 0 ? 1 : -1) * 3));
    ctx.stroke();
  }

  // Delicate moss flecks for organic outdoor realism
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = '#4f7332';
  for (let i = 0; i < 28; i++) {
    ctx.beginPath();
    ctx.ellipse((i * 71) % 256, 260 + ((i * 53) % 240), 7 + (i % 8), 14 + (i % 12), 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return finalizeColorTexture(canvas, maxAnisotropy, 1, 2);
}

/** Linear grayscale bump map paired with createBarkTexture for deep bark relief. */
export function createBarkBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 72; i++) {
    const x = (i * 19 + ((i * 7) % 13)) % 256;
    const w = 5 + (i % 9);
    const l = i % 2 === 0 ? 220 : 40;
    ctx.fillStyle = `rgb(${l},${l},${l})`;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 7, 170, x - 7, 340, x, 512);
    ctx.lineTo(x + w, 512);
    ctx.lineTo(x + w, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.needsUpdate = true;
  return tex;
}

/** Ringed tropical palm trunk texture with organic fibrous leaf scars. */
export function createPalmBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#6f533c';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 26) {
    ctx.fillStyle = 'rgba(42, 26, 14, 0.48)';
    ctx.fillRect(0, y, 256, 7);
    ctx.fillStyle = 'rgba(210, 178, 142, 0.24)';
    ctx.fillRect(0, y + 7, 256, 5);
  }
  // Fine vertical fibers
  ctx.strokeStyle = 'rgba(55, 36, 22, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = (i * 17) % 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + ((i % 3) - 1) * 4, 512);
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, maxAnisotropy, 1, 2);
}

/** Lush multi-layered painted foliage canopy texture with bright sunlit leaf tips & deep shade. */
export function createLeafCanopyTexture(
  baseHex: string,
  highlightHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Darker inner shadow leaf clusters
  for (let i = 0; i < 160; i++) {
    const x = (i * 67 + 17) % 256;
    const y = (i * 103 + 29) % 256;
    const r = 10 + (i % 14);
    ctx.fillStyle = 'rgba(10, 24, 10, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.62, (i * 0.7) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mid-tone individual organic leaf blades
  for (let i = 0; i < 240; i++) {
    const x = (i * 43 + 11) % 256;
    const y = (i * 79 + 31) % 256;
    const r = 6 + (i % 10);
    ctx.fillStyle = i % 3 === 0 ? highlightHex : baseHex;
    ctx.globalAlpha = i % 3 === 0 ? 0.68 : 0.82;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.15, r * 0.56, (i * 1.1) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sunlit tiny leaf tip sparkles
  ctx.fillStyle = 'rgba(255, 252, 224, 0.34)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 91 + 7) % 256;
    const y = (i * 59 + 13) % 256;
    ctx.beginPath();
    ctx.ellipse(x, y, 5, 3, (i * 0.9) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return finalizeColorTexture(canvas, maxAnisotropy, 1.5, 1.5);
}

/** Alpha-cutout feathered tropical palm frond blade with central stem & individual leaflets. */
export function createPalmFrondTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  // Draw feathered palm leaflets on both sides of the central rachis stem
  for (let i = 0; i < 28; i++) {
    const t = i / 27;
    const y = 30 + t * 452;
    const span = Math.sin(Math.pow(t, 0.78) * Math.PI) * 112 + 12;
    const green = i % 3 === 0 ? '#1f8a3e' : i % 3 === 1 ? '#2ba84a' : '#3ec054';
    ctx.fillStyle = green;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(128 + side * span * 0.55, y - 16, 128 + side * span, y + 18);
      ctx.quadraticCurveTo(128 + side * span * 0.45, y + 6, 128, y + 9);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Central arched palm stem
  ctx.fillStyle = '#5c913b';
  ctx.fillRect(124, 24, 8, 468);
  const tex = finalizeColorTexture(canvas, maxAnisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Subtle velvety skin linear bump map so skin reads naturally soft under studio lighting. */
export function createSkinBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = (i * 37) % 128;
    const y = (i * 71) % 128;
    const v = 118 + ((i * 19) % 20);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural diagonal twill / woven fabric bump map so garments read like real tailored cloth. */
export function createFabricBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const twill = ((x + y) % 8 < 4 ? 14 : -14) + ((x - y + 128) % 6 < 2 ? 6 : -6);
      const v = Math.max(92, Math.min(168, 128 + twill));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.5);
  tex.needsUpdate = true;
  return tex;
}

/** High-detail glossy Pixar 3D eyeball iris & sclera texture with radial fibers and limbal ring. */
export function createIrisTexture(
  coreHex: string,
  midHex: string,
  outerHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;

  // Warm slightly ivory sclera (never stark synthetic #ffffff)
  const scleraGrad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 128);
  scleraGrad.addColorStop(0, '#fcfaf7');
  scleraGrad.addColorStop(0.75, '#f2ece5');
  scleraGrad.addColorStop(1, '#d8cac1');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Outer limbal ring
  const irisR = 86;
  ctx.fillStyle = outerHex;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR + 5, 0, Math.PI * 2);
  ctx.fill();

  // Rich radial iris gradient
  const iGrad = ctx.createRadialGradient(cx, cy + 12, 14, cx, cy, irisR);
  iGrad.addColorStop(0, midHex);
  iGrad.addColorStop(0.52, coreHex);
  iGrad.addColorStop(0.88, outerHex);
  iGrad.addColorStop(1, '#090706');
  ctx.fillStyle = iGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Fine radial iris fibers
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,228,196,0.16)' : 'rgba(12,8,6,0.22)';
    ctx.lineWidth = i % 3 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28);
    ctx.lineTo(cx + Math.cos(a) * (irisR - 2), cy + Math.sin(a) * (irisR - 2));
    ctx.stroke();
  }
  ctx.restore();

  // Soft lower iris crescent glow (classic Pixar animated eye warmth)
  const crescent = ctx.createRadialGradient(cx, cy + 44, 6, cx, cy + 44, 54);
  crescent.addColorStop(0, 'rgba(255,226,184,0.34)');
  crescent.addColorStop(1, 'rgba(255,226,184,0)');
  ctx.fillStyle = crescent;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR - 2, 0, Math.PI * 2);
  ctx.fill();

  // Deep crisp pupil
  ctx.fillStyle = '#070606';
  ctx.beginPath();
  ctx.arc(cx, cy, 40, 0, Math.PI * 2);
  ctx.fill();

  // Subtle upper eyelid cast shadow
  const shadow = ctx.createLinearGradient(0, cy - irisR - 8, 0, cy - 18);
  shadow.addColorStop(0, 'rgba(18,10,8,0.42)');
  shadow.addColorStop(1, 'rgba(18,10,8,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, 256, cy - 18);

  // Double glossy studio catchlights
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath();
  ctx.ellipse(cx - 26, cy - 28, 20, 15, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.beginPath();
  ctx.arc(cx + 28, cy + 26, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Washed indigo/tinted denim twill canvas texture with subtle stonewash gradient & seam texture. */
export function createDenimTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const col = new THREE.Color(baseHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, `rgb(${Math.max(0, r - 18)},${Math.max(0, g - 16)},${Math.max(0, b - 12)})`);
  grad.addColorStop(0.45, `rgb(${Math.min(255, r + 24)},${Math.min(255, g + 26)},${Math.min(255, b + 30)})`);
  grad.addColorStop(1, `rgb(${Math.max(0, r - 22)},${Math.max(0, g - 20)},${Math.max(0, b - 16)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal indigo/white denim weave threads
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.065)' : 'rgba(10,18,34,0.075)';
    ctx.fillRect(0, y, 256, 1);
  }
  for (let x = -256; x < 512; x += 6) {
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 256, 256);
    ctx.stroke();
  }
  // Subtle whiskering creases near hips
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2.5;
  for (const wy of [58, 76, 94]) {
    ctx.beginPath();
    ctx.moveTo(16, wy);
    ctx.quadraticCurveTo(128, wy + 10, 240, wy - 4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Ribbed knit / cotton fleece micro-bump map for cozy sweatshirts, collars, and fitted tanks. */
export function createRibbedFabricBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = '#a6a6a6';
    ctx.fillRect(x, 0, 2, 128);
    ctx.fillStyle = '#5c5c5c';
    ctx.fillRect(x + 2, 0, 2, 128);
  }
  for (let i = 0; i < 650; i++) {
    const px = (i * 41) % 128;
    const py = (i * 73) % 128;
    const v = 114 + ((i * 23) % 28);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(px, py, 2, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

/** Clean close-cropped clipper fade texture blending textured hair smoothly into skin at temples & nape. */
export function createFadeHairTexture(
  hairHex: string,
  skinHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, hairHex);
  grad.addColorStop(0.56, hairHex);
  grad.addColorStop(0.76, hairHex);
  grad.addColorStop(0.95, skinHex);
  grad.addColorStop(1.0, skinHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle short clipped hair stipple grain
  for (let i = 0; i < 2400; i++) {
    const x = (i * 37 + (i * i) % 19) % 256;
    const y = (i * 53) % 220;
    const fadeProb = y < 145 ? 0.28 : Math.max(0.02, 0.24 * (1 - (y - 145) / 80));
    ctx.fillStyle = i % 2 === 0 ? `rgba(0,0,0,${fadeProb})` : `rgba(255,255,255,${fadeProb * 0.25})`;
    ctx.fillRect(x, y, 2, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
