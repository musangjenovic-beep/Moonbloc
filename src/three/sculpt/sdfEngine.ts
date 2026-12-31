import type { SculptRecipe, SdfPrimitive, SdfShape } from './sculpt';

interface CompiledPrimitive {
  shape: SdfShape;
  op: 'union' | 'subtract' | 'intersect';
  blend: number;
  px: number;
  py: number;
  pz: number;
  m00: number; m01: number; m02: number;
  m10: number; m11: number; m12: number;
  m20: number; m21: number; m22: number;
  sx: number;
  sy: number;
  sz: number;
  // Tapered capsule segment endpoints & radii
  ax: number; ay: number; az: number;
  bax: number; bay: number; baz: number;
  l2: number; il2: number;
  r1: number; r2: number; rr: number; a2: number;
  param: number;
  minX: number; maxX: number;
  minY: number; maxY: number;
  minZ: number; maxZ: number;
  boundRadius: number;
}

function buildInvRotMatrix(rxDeg: number, ryDeg: number, rzDeg: number) {
  const rx = (rxDeg * Math.PI) / 180;
  const ry = (ryDeg * Math.PI) / 180;
  const rz = (rzDeg * Math.PI) / 180;

  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  const r00 = cy * cz;
  const r01 = sx * sy * cz - cx * sz;
  const r02 = cx * sy * cz + sx * sz;

  const r10 = cy * sz;
  const r11 = sx * sy * sz + cx * cz;
  const r12 = cx * sy * sz - sx * cz;

  const r20 = -sy;
  const r21 = sx * cy;
  const r22 = cx * cy;

  return {
    m00: r00, m01: r10, m02: r20,
    m10: r01, m11: r11, m12: r21,
    m20: r02, m21: r12, m22: r22,
  };
}

function estimateBoundRadius(prim: SdfPrimitive): number {
  if (prim.shape === 'taperedCapsule' && prim.from && prim.to) {
    const halfLen =
      Math.hypot(
        prim.to[0] - prim.from[0],
        prim.to[1] - prim.from[1],
        prim.to[2] - prim.from[2]
      ) * 0.5;
    const maxR = Math.max(prim.r1 ?? prim.size[0], prim.r2 ?? prim.size[0], 0.01);
    return halfLen + maxR + 0.06;
  }
  const [sx, sy, sz] = prim.size;
  if (prim.shape === 'torus') return Math.abs(sx) + Math.abs(sy) + 0.08;
  if (prim.shape === 'capsule' || prim.shape === 'cylinder') return Math.hypot(sx, sy + sx) + 0.08;
  if (prim.shape === 'cone') return Math.hypot(Math.max(sx, sz), sy) + 0.08;
  return Math.hypot(sx, sy, sz) + 0.08;
}

function compileOne(p: SdfPrimitive, mirror: boolean): CompiledPrimitive {
  const sx = Math.max(0.008, Math.abs(p.size[0]));
  const sy = Math.max(0.008, Math.abs(p.size[1]));
  const sz = Math.max(0.008, Math.abs(p.size[2]));
  const rot = p.rot ?? [0, 0, 0];
  const mat = buildInvRotMatrix(rot[0], mirror ? -rot[1] : rot[1], mirror ? -rot[2] : rot[2]);
  const blend = Math.max(0, p.blend ?? 0.04);

  if (p.shape === 'taperedCapsule' && p.from && p.to) {
    const ax = mirror ? -p.from[0] : p.from[0];
    const ay = p.from[1];
    const az = p.from[2];
    const bx = mirror ? -p.to[0] : p.to[0];
    const by = p.to[1];
    const bz = p.to[2];

    const bax = bx - ax;
    const bay = by - ay;
    const baz = bz - az;
    const l2 = bax * bax + bay * bay + baz * baz;
    const len = Math.sqrt(l2);

    let r1 = Math.max(0.006, Math.abs(p.r1 ?? sx));
    let r2 = Math.max(0.006, Math.abs(p.r2 ?? sx));
    // Clamp radius difference so roundCone remains geometrically well-defined
    if (len > 1e-5 && Math.abs(r1 - r2) > len * 0.96) {
      const mid = (r1 + r2) * 0.5;
      const halfDiff = len * 0.48;
      if (r1 > r2) {
        r1 = mid + halfDiff;
        r2 = Math.max(0.006, mid - halfDiff);
      } else {
        r2 = mid + halfDiff;
        r1 = Math.max(0.006, mid - halfDiff);
      }
    }

    const rr = r1 - r2;
    const a2 = Math.max(1e-6, l2 - rr * rr);
    const il2 = l2 > 1e-8 ? 1.0 / l2 : 1.0;

    const px = (ax + bx) * 0.5;
    const py = (ay + by) * 0.5;
    const pz = (az + bz) * 0.5;
    const maxR = Math.max(r1, r2);
    const boundRadius = len * 0.5 + maxR + 0.06;

    return {
      shape: 'taperedCapsule',
      op: p.op,
      blend,
      px,
      py,
      pz,
      ...mat,
      sx: maxR,
      sy: len * 0.5,
      sz: maxR,
      ax, ay, az,
      bax, bay, baz,
      l2, il2, r1, r2, rr, a2,
      param: 0,
      minX: Math.min(ax, bx) - maxR - blend - 0.06,
      maxX: Math.max(ax, bx) + maxR + blend + 0.06,
      minY: Math.min(ay, by) - maxR - blend - 0.06,
      maxY: Math.max(ay, by) + maxR + blend + 0.06,
      minZ: Math.min(az, bz) - maxR - blend - 0.06,
      maxZ: Math.max(az, bz) + maxR + blend + 0.06,
      boundRadius,
    };
  }

  const px = mirror ? -p.pos[0] : p.pos[0];
  const py = p.pos[1];
  const pz = p.pos[2];
  const boundRadius = estimateBoundRadius({ ...p, size: [sx, sy, sz] });
  const pad = boundRadius + blend + 0.06;

  return {
    shape: p.shape === 'taperedCapsule' ? 'capsule' : p.shape,
    op: p.op,
    blend,
    px,
    py,
    pz,
    ...mat,
    sx,
    sy,
    sz,
    ax: 0, ay: 0, az: 0,
    bax: 0, bay: 0, baz: 0,
    l2: 1, il2: 1, r1: sx, r2: sx, rr: 0, a2: 1,
    param: p.param ?? 0.06,
    minX: px - pad,
    maxX: px + pad,
    minY: py - pad,
    maxY: py + pad,
    minZ: pz - pad,
    maxZ: pz + pad,
    boundRadius,
  };
}

function compilePrimitives(primitives: SdfPrimitive[]): CompiledPrimitive[] {
  const compiled: CompiledPrimitive[] = [];
  for (const p of primitives) {
    compiled.push(compileOne(p, false));
    if (p.mirrorX) {
      const hasOffset =
        p.shape === 'taperedCapsule' && p.from && p.to
          ? Math.abs(p.from[0]) > 0.005 || Math.abs(p.to[0]) > 0.005
          : Math.abs(p.pos[0]) > 0.005;
      if (hasOffset) {
        compiled.push(compileOne(p, true));
      }
    }
  }
  return compiled;
}

function evalPrimitive(c: CompiledPrimitive, wx: number, wy: number, wz: number): number {
  if (c.shape === 'taperedCapsule') {
    const pax = wx - c.ax;
    const pay = wy - c.ay;
    const paz = wz - c.az;
    if (c.l2 < 1e-7) return Math.hypot(pax, pay, paz) - Math.max(c.r1, c.r2);

    const y = pax * c.bax + pay * c.bay + paz * c.baz;
    const z = y - c.l2;

    const cx = pax * c.l2 - c.bax * y;
    const cy = pay * c.l2 - c.bay * y;
    const cz = paz * c.l2 - c.baz * y;
    const x2 = cx * cx + cy * cy + cz * cz;

    const y2 = y * y * c.l2;
    const z2 = z * z * c.l2;

    const signRR = c.rr > 0 ? 1 : c.rr < 0 ? -1 : 0;
    const k = signRR * c.rr * c.rr * x2;

    if ((z > 0 ? 1 : z < 0 ? -1 : 0) * c.a2 * z2 > k) {
      return Math.sqrt(x2 + z2) * c.il2 - c.r2;
    }
    if ((y > 0 ? 1 : y < 0 ? -1 : 0) * c.a2 * y2 < k) {
      return Math.sqrt(x2 + y2) * c.il2 - c.r1;
    }
    return (Math.sqrt(x2 * c.a2 * c.il2) + y * c.rr) * c.il2 - c.r1;
  }

  const dx = wx - c.px;
  const dy = wy - c.py;
  const dz = wz - c.pz;

  const x = c.m00 * dx + c.m01 * dy + c.m02 * dz;
  const y = c.m10 * dx + c.m11 * dy + c.m12 * dz;
  const z = c.m20 * dx + c.m21 * dy + c.m22 * dz;

  switch (c.shape) {
    case 'sphere':
      return Math.hypot(x, y, z) - c.sx;

    case 'ellipsoid': {
      const kx0 = x / c.sx;
      const ky0 = y / c.sy;
      const kz0 = z / c.sz;
      const k0 = Math.hypot(kx0, ky0, kz0);
      if (k0 < 1e-6) return -Math.min(c.sx, c.sy, c.sz);
      const kx1 = x / (c.sx * c.sx);
      const ky1 = y / (c.sy * c.sy);
      const kz1 = z / (c.sz * c.sz);
      const k1 = Math.hypot(kx1, ky1, kz1);
      return (k0 * (k0 - 1.0)) / k1;
    }

    case 'box': {
      const qx = Math.abs(x) - c.sx;
      const qy = Math.abs(y) - c.sy;
      const qz = Math.abs(z) - c.sz;
      const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
      const inn = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
      return out + inn;
    }

    case 'roundBox': {
      const r = Math.min(c.param, c.sx * 0.8, c.sy * 0.8, c.sz * 0.8);
      const qx = Math.abs(x) - (c.sx - r);
      const qy = Math.abs(y) - (c.sy - r);
      const qz = Math.abs(z) - (c.sz - r);
      const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
      const inn = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
      return out + inn - r;
    }

    case 'capsule': {
      const cy = Math.max(-c.sy, Math.min(c.sy, y));
      return Math.hypot(x, y - cy, z) - c.sx;
    }

    case 'cylinder': {
      const dr = Math.hypot(x, z) - c.sx;
      const dy2 = Math.abs(y) - c.sy;
      const out = Math.hypot(Math.max(dr, 0), Math.max(dy2, 0));
      const inn = Math.min(Math.max(dr, dy2), 0);
      return out + inn;
    }

    case 'cone': {
      const r1 = c.sx;
      const h = c.sy;
      const r2 = Math.max(0.004, c.sz);
      const qx = Math.hypot(x, z);
      const qy = y;

      const k1x = r2;
      const k1y = h;
      const k2x = r2 - r1;
      const k2y = 2.0 * h;

      const cax = qx - Math.min(qx, qy < 0.0 ? r1 : r2);
      const cay = Math.abs(qy) - h;

      const k2Dot = k2x * k2x + k2y * k2y;
      const t = Math.max(0, Math.min(1, ((k1x - qx) * k2x + (k1y - qy) * k2y) / k2Dot));
      const cbx = qx - k1x + k2x * t;
      const cby = qy - k1y + k2y * t;

      const s = cbx < 0.0 && cay < 0.0 ? -1.0 : 1.0;
      return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
    }

    case 'torus': {
      const qx = Math.hypot(x, z) - c.sx;
      return Math.hypot(qx, y) - c.sy;
    }

    default:
      return Math.hypot(x, y, z) - c.sx;
  }
}

function opSmoothUnion(d1: number, d2: number, k: number): number {
  if (k <= 1e-4) return Math.min(d1, d2);
  const h = Math.max(k - Math.abs(d1 - d2), 0.0) / k;
  return Math.min(d1, d2) - h * h * k * 0.25;
}

function opSmoothSubtraction(d1: number, d2: number, k: number): number {
  if (k <= 1e-4) return Math.max(d1, -d2);
  const h = Math.max(k - Math.abs(-d2 - d1), 0.0) / k;
  return Math.max(d1, -d2) + h * h * k * 0.25;
}

function opSmoothIntersection(d1: number, d2: number, k: number): number {
  if (k <= 1e-4) return Math.max(d1, d2);
  const h = Math.max(k - Math.abs(d1 - d2), 0.0) / k;
  return Math.max(d1, d2) + h * h * k * 0.25;
}

function hash3(ix: number, iy: number, iz: number): number {
  let n = ix * 374761393 + iy * 668265263 + iz * 2147483647;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;

  return (nxy0 + (nxy1 - nxy0) * uz) * 2 - 1;
}

export interface SdfGridResult {
  field: Float32Array;
  nx: number;
  ny: number;
  nz: number;
  min: [number, number, number];
  max: [number, number, number];
}

export function evaluateRecipeToGrid(recipe: SculptRecipe, resolution = 96): SdfGridResult {
  const compiled = compilePrimitives(recipe.primitives);
  if (compiled.length === 0) {
    compiled.push(
      compileOne(
        {
          id: 'fallback',
          shape: 'sphere',
          op: 'union',
          blend: 0,
          pos: [0, 0, 0],
          size: [1, 1, 1],
        },
        false
      )
    );
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const c of compiled) {
    if (c.op === 'subtract') continue;
    minX = Math.min(minX, c.minX);
    minY = Math.min(minY, c.minY);
    minZ = Math.min(minZ, c.minZ);
    maxX = Math.max(maxX, c.maxX);
    maxY = Math.max(maxY, c.maxY);
    maxZ = Math.max(maxZ, c.maxZ);
  }

  if (!Number.isFinite(minX)) {
    minX = minY = minZ = -1.4;
    maxX = maxY = maxZ = 1.4;
  }

  // Only enforce symmetric X bounds when the sculpture itself is symmetric
  if (recipe.suggestedSymmetry !== false) {
    const absMaxX = Math.max(Math.abs(minX), Math.abs(maxX));
    minX = -absMaxX;
    maxX = absMaxX;
  }

  const spanX = Math.max(0.25, maxX - minX);
  const spanY = Math.max(0.25, maxY - minY);
  const spanZ = Math.max(0.25, maxZ - minZ);

  // Voxel-budget-driven isotropic step so elongated arms, hands & thin fingers get ultra-fine resolution
  const targetVoxels = resolution * resolution * resolution;
  const volume = spanX * spanY * spanZ;
  const voxelStep = Math.cbrt(volume / targetVoxels);

  const nx = Math.max(36, Math.min(200, Math.round(spanX / voxelStep)));
  const ny = Math.max(36, Math.min(200, Math.round(spanY / voxelStep)));
  const nz = Math.max(36, Math.min(200, Math.round(spanZ / voxelStep)));

  const field = new Float32Array(nx * ny * nz);
  const dx = spanX / (nx - 1);
  const dy = spanY / (ny - 1);
  const dz = spanZ / (nz - 1);

  // Nyquist stability floor: keep thin union limbs/fingers/phalanges at least ~1.15 voxels thick so MC never breaks them into beads
  const minFeatureR = Math.max(dx, dy, dz) * 1.15;
  for (const c of compiled) {
    if (c.op !== 'union') continue;
    if (c.shape === 'taperedCapsule') {
      if (c.r1 < minFeatureR || c.r2 < minFeatureR) {
        c.r1 = Math.max(c.r1, minFeatureR);
        c.r2 = Math.max(c.r2, minFeatureR);
        const len = Math.sqrt(c.l2);
        if (len > 1e-5 && Math.abs(c.r1 - c.r2) > len * 0.96) {
          const mid = (c.r1 + c.r2) * 0.5;
          const halfDiff = len * 0.48;
          if (c.r1 > c.r2) {
            c.r1 = mid + halfDiff;
            c.r2 = Math.max(minFeatureR * 0.85, mid - halfDiff);
          } else {
            c.r2 = mid + halfDiff;
            c.r1 = Math.max(minFeatureR * 0.85, mid - halfDiff);
          }
        }
        c.rr = c.r1 - c.r2;
        c.a2 = Math.max(1e-6, c.l2 - c.rr * c.rr);
      }
    } else if (c.shape === 'capsule') {
      c.sx = Math.max(c.sx, minFeatureR);
    }
  }

  const noiseAmp = recipe.detail?.noiseAmplitude ?? 0;
  const noiseFreq = recipe.detail?.noiseFrequency ?? 6.0;
  const twistRad = ((recipe.detail?.twistY ?? 0) * Math.PI) / 180;
  const taperY = recipe.detail?.taperY ?? 0;

  let idx = 0;
  for (let iz = 0; iz < nz; iz++) {
    const wz0 = minZ + iz * dz;
    for (let iy = 0; iy < ny; iy++) {
      const wy = minY + iy * dy;
      const taperScale = taperY !== 0 ? Math.max(0.4, 1 + taperY * wy) : 1;
      const twistAngle = twistRad !== 0 ? twistRad * wy : 0;
      const cosT = twistAngle !== 0 ? Math.cos(twistAngle) : 1;
      const sinT = twistAngle !== 0 ? Math.sin(twistAngle) : 0;

      for (let ix = 0; ix < nx; ix++) {
        const wx0 = minX + ix * dx;

        let wx = wx0 / taperScale;
        let wz = wz0 / taperScale;
        if (twistAngle !== 0) {
          const rx = wx * cosT - wz * sinT;
          const rz = wx * sinT + wz * cosT;
          wx = rx;
          wz = rz;
        }

        let d = 1e6;
        for (let p = 0; p < compiled.length; p++) {
          const c = compiled[p];
          // Safe bounding sphere early-out to accelerate high-res grids
          if (p > 0) {
            const distToCenter = Math.hypot(wx - c.px, wy - c.py, wz - c.pz);
            const lowerBound = distToCenter - c.boundRadius;
            if (c.op === 'union' && lowerBound > d + c.blend) {
              continue;
            }
            if (c.op === 'subtract' && lowerBound > -d + c.blend) {
              continue;
            }
          }

          const dp = evalPrimitive(c, wx, wy, wz);
          if (p === 0 && c.op === 'union') {
            d = dp;
          } else if (c.op === 'union') {
            d = opSmoothUnion(d, dp, c.blend);
          } else if (c.op === 'subtract') {
            d = opSmoothSubtraction(d, dp, c.blend);
          } else if (c.op === 'intersect') {
            d = opSmoothIntersection(d, dp, c.blend);
          }
        }

        if (noiseAmp > 0 && Math.abs(d) < 0.18) {
          d += noise3D(wx * noiseFreq, wy * noiseFreq, wz * noiseFreq) * noiseAmp;
        }

        field[idx++] = d;
      }
    }
  }

  return {
    field,
    nx,
    ny,
    nz,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  };
}
