import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {
  CharacterConfig,
  ExpressionType,
  GlassesType,
  HairStyle,
  HatType,
  MouthViseme,
  PropType,
  ScenePresetId,
} from '../types/studio';
import {
  createAwningTexture,
  createBarkBumpTexture,
  createBarkTexture,
  createContactShadowTexture,
  createCrosswalkTexture,
  createFaceTexture,
  createGrassTexture,
  createLeafCanopyTexture,
  createMouthVisemeTexture,
  createPalmBarkTexture,
  createPalmFrondTexture,
  createRoadTexture,
  createShirtTexture,
  createSidewalkTexture,
  createSignTexture,
  createSkinBumpTexture,
  createWaterTexture,
} from './textures';

export interface CharacterRig {
  id: string;
  config: CharacterConfig;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  selectionRing: THREE.Mesh;
  faceMaterial: THREE.MeshStandardMaterial;
  mouthMaterial: THREE.MeshStandardMaterial;
  mouthDecal: THREE.Mesh;
  faceTextures: Partial<Record<ExpressionType, { open: THREE.CanvasTexture; blink: THREE.CanvasTexture }>>;
  eyesOnlyTextures: Partial<Record<ExpressionType, { open: THREE.CanvasTexture; blink: THREE.CanvasTexture }>>;
  mouthTextures: Partial<Record<MouthViseme, THREE.CanvasTexture>>;
  getFaceTexture: (expr: ExpressionType, blink: boolean) => THREE.CanvasTexture;
  getEyesOnlyTexture: (expr: ExpressionType, blink: boolean) => THREE.CanvasTexture;
  getMouthTexture: (viseme: MouthViseme) => THREE.CanvasTexture;
  hitbox: THREE.Mesh;
  phaseOffset: number;
  bounceVelocity: number;
  bounceHeight: number;
  waveBoost: number;
}

export interface MinibusRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  headlights: THREE.MeshStandardMaterial;
  hornFlash: number;
  angle: number;
}

export interface VehicleRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  angle: number;
}

export interface EnvironmentRig {
  root: THREE.Group;
  fountainWater?: THREE.Mesh;
  fountainJets: THREE.Mesh[];
  lampLights: THREE.MeshStandardMaterial[];
  palmCrowns: THREE.Object3D[];
  update?: (time: number, dt: number) => void;
  dispose: () => void;
}

const sharedContactShadowTex = createContactShadowTexture();
const sharedSkinBumpTex = createSkinBumpTexture(4);

// Deterministic organic head surface evaluator so skull, face decal, and mouth decal match identically
const HEAD_RX = 0.285;
const HEAD_RY = 0.355;
const HEAD_RZ = 0.312;

function evalHumanHeadPoint(theta: number, phi: number, offset = 0, out = new THREE.Vector3()): THREE.Vector3 {
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  // Subtle anatomical sculpting: fuller cranium, soft cheekbones, tapered jaw & chin
  let widthScale = 1.0;
  let depthScale = 1.0;
  let zShift = 0.0;

  if (sinPhi > 0.08) {
    // Upper cranium slightly rounder and slightly deeper toward the back of the skull
    widthScale = 1.0 + sinPhi * 0.07 - Math.max(0, sinPhi - 0.65) * 0.1;
    if (cosT < 0) {
      depthScale = 1.0 + (-cosT) * sinPhi * 0.1;
    }
  } else {
    // Lower face: gentle cheekbone fullness around -0.1, smooth taper toward chin
    const jawT = Math.min(1, (-sinPhi - 0.08) / 0.92);
    const cheek = Math.exp(-Math.pow((sinPhi + 0.12) * 5.2, 2)) * Math.max(0, cosT) * 0.055;
    widthScale = 1.0 - jawT * jawT * 0.28 + cheek;
    depthScale = 1.0 - jawT * 0.14;
    // Slight forward chin projection
    if (cosT > 0.2) {
      zShift = Math.exp(-Math.pow((sinPhi + 0.78) * 4.0, 2)) * cosT * 0.022;
    }
  }

  const rx = HEAD_RX * widthScale + offset;
  const ry = HEAD_RY + offset;
  const rz = HEAD_RZ * depthScale + offset;

  out.set(rx * cosPhi * sinT, ry * sinPhi, rz * cosPhi * cosT + zShift);
  return out;
}

function createHumanHeadGeometry(): THREE.BufferGeometry {
  const segU = 36;
  const segV = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const phi = -Math.PI / 2 + v * Math.PI;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = -Math.PI + u * Math.PI * 2;
      evalHumanHeadPoint(theta, phi, 0, p);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createHeadPatchGeometry(
  radialOffset: number,
  origin?: THREE.Vector3,
  thetaRange = 0.86,
  phiMin = -0.78,
  phiMax = 0.64,
  segU = 22,
  segV = 18
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const ox = origin?.x ?? 0;
  const oy = origin?.y ?? 0;
  const oz = origin?.z ?? 0;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const phi = phiMin + v * (phiMax - phiMin);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = -thetaRange + u * (thetaRange * 2);
      evalHumanHeadPoint(theta, phi, radialOffset, p);
      positions.push(p.x - ox, p.y - oy, p.z - oz);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSkullCapGeometry(
  scale = 1.045,
  phiStart = 0.14,
  backDrop = 0.56
): THREE.BufferGeometry {
  const segU = 28;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = -Math.PI + u * Math.PI * 2;
      // Hairline sweeps higher at the forehead (+Z) and lower at the nape (-Z)
      const frontWeight = Math.max(0, Math.cos(theta));
      const lowEdge = THREE.MathUtils.lerp(-backDrop, phiStart, Math.pow(frontWeight, 0.8));
      const phi = lowEdge + v * (Math.PI / 2 - lowEdge);
      evalHumanHeadPoint(theta, phi, 0.015, p);
      positions.push(p.x * scale, p.y * (scale * 0.995) + 0.012, p.z * scale);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildHairMesh(style: HairStyle, hairMat: THREE.Material, beadMat: THREE.Material): THREE.Group {
  const hair = new THREE.Group();

  // Contoured skull-hugging base cap for every hairstyle (no blocky cubes!)
  const baseCap = new THREE.Mesh(
    createSkullCapGeometry(1.045, style === 'flattop' ? 0.28 : 0.24, 0.62),
    hairMat
  );
  baseCap.castShadow = true;
  baseCap.receiveShadow = true;
  hair.add(baseCap);

  if (style === 'afro') {
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.39, 20, 16), hairMat);
    main.position.set(0, 0.14, -0.05);
    main.scale.set(1.04, 0.92, 1.0);
    main.castShadow = true;
    hair.add(main);
    const curlGeo = new THREE.SphereGeometry(0.145, 10, 8);
    const puffs = [
      [-0.24, 0.24, 0.06], [0.24, 0.24, 0.06], [0, 0.34, 0.04],
      [-0.26, 0.1, -0.18], [0.26, 0.1, -0.18], [0, 0.22, -0.26],
      [-0.14, 0.34, -0.12], [0.14, 0.34, -0.12], [0, 0.08, -0.34],
      [-0.31, 0.02, -0.04], [0.31, 0.02, -0.04],
    ];
    for (const [px, py, pz] of puffs) {
      const puff = new THREE.Mesh(curlGeo, hairMat);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      hair.add(puff);
    }
  } else if (style === 'flattop') {
    // Smooth tapered high-top fade (rounded sides, crisp contoured crown)
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.265, 0.2, 22), hairMat);
    crown.position.set(0, 0.32, -0.02);
    crown.scale.set(1.0, 1.0, 1.06);
    crown.castShadow = true;
    hair.add(crown);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hairMat);
    dome.position.set(0, 0.415, -0.02);
    dome.scale.set(1.0, 0.18, 1.06);
    hair.add(dome);
  } else if (style === 'braids') {
    const beadGeo = new THREE.SphereGeometry(0.04, 8, 8);
    // Natural curved flowing braids using CatmullRomCurve3 + TubeGeometry
    const addBraid = (sx: number, sy: number, sz: number, dx: number, dy: number, dz: number, withBead: boolean) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, sy, sz),
        new THREE.Vector3(sx + dx * 0.45, sy + dy * 0.38, sz + dz * 0.4),
        new THREE.Vector3(sx + dx * 0.85, sy + dy * 0.72, sz + dz * 0.7),
        new THREE.Vector3(sx + dx, sy + dy, sz + dz),
      ]);
      const strand = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.032, 6, false), hairMat);
      strand.castShadow = true;
      hair.add(strand);
      if (withBead) {
        const bead = new THREE.Mesh(beadGeo, beadMat);
        bead.position.set(sx + dx * 0.92, sy + dy * 0.92, sz + dz * 0.92);
        hair.add(bead);
      }
    };
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 4; i++) {
        const z = 0.08 - i * 0.1;
        addBraid(side * 0.25, 0.22 - i * 0.02, z, side * 0.11, -0.62, -0.04 - i * 0.02, i % 2 === 0);
      }
    }
    for (let i = -2; i <= 2; i++) {
      addBraid(i * 0.09, 0.16, -0.27, i * 0.03, -0.58, -0.1, i === 0);
    }
  } else if (style === 'dreads') {
    const addLoc = (sx: number, sy: number, sz: number, dx: number, dy: number, dz: number) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, sy, sz),
        new THREE.Vector3(sx + dx * 0.5, sy + dy * 0.42, sz + dz * 0.5),
        new THREE.Vector3(sx + dx, sy + dy, sz + dz),
      ]);
      const loc = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.038, 7, false), hairMat);
      loc.castShadow = true;
      hair.add(loc);
    };
    const starts: Array<[number, number, number, number, number, number]> = [
      [-0.25, 0.2, 0.12, -0.12, -0.42, -0.02],
      [-0.28, 0.18, -0.02, -0.12, -0.46, -0.06],
      [-0.24, 0.15, -0.18, -0.1, -0.48, -0.1],
      [0.25, 0.2, 0.12, 0.12, -0.42, -0.02],
      [0.28, 0.18, -0.02, 0.12, -0.46, -0.06],
      [0.24, 0.15, -0.18, 0.1, -0.48, -0.1],
      [-0.14, 0.15, -0.27, -0.06, -0.5, -0.12],
      [0.0, 0.14, -0.3, 0.0, -0.52, -0.13],
      [0.14, 0.15, -0.27, 0.06, -0.5, -0.12],
      [-0.12, 0.32, 0.1, -0.08, -0.06, 0.16],
      [0.0, 0.35, 0.08, 0.0, -0.08, 0.17],
      [0.12, 0.32, 0.1, 0.08, -0.06, 0.16],
    ];
    for (const [sx, sy, sz, dx, dy, dz] of starts) {
      addLoc(sx, sy, sz, dx, dy, dz);
    }
  } else if (style === 'twists') {
    const puffGeo = new THREE.SphereGeometry(0.088, 10, 8);
    for (let i = -2; i <= 2; i++) {
      for (let j = -1; j <= 1; j++) {
        const p = new THREE.Mesh(puffGeo, hairMat);
        p.position.set(i * 0.095, 0.33 + (1 - Math.abs(i) * 0.16) * 0.04 + (j === 0 ? 0.03 : 0), j * 0.125 - 0.02);
        p.castShadow = true;
        hair.add(p);
      }
    }
    const twistGeo = new THREE.CapsuleGeometry(0.032, 0.28, 5, 8);
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(twistGeo, hairMat);
        t.position.set(side * 0.295, 0.06, 0.02 - i * 0.11);
        t.rotation.z = side * 0.16;
        hair.add(t);
      }
    }
  } else {
    // Soft modern natural fade with organic textured crown curls
    const bumpGeo = new THREE.SphereGeometry(0.09, 10, 8);
    const bumps = [
      [-0.17, 0.3, 0.13], [-0.05, 0.34, 0.16], [0.08, 0.33, 0.15], [0.19, 0.29, 0.1],
      [-0.17, 0.34, -0.01], [0.0, 0.38, -0.01], [0.17, 0.34, -0.02],
      [-0.14, 0.31, -0.15], [0.04, 0.34, -0.16], [0.16, 0.3, -0.14],
    ];
    for (const [bx, by, bz] of bumps) {
      const b = new THREE.Mesh(bumpGeo, hairMat);
      b.position.set(bx, by, bz);
      b.scale.set(1.05, 0.78, 1.0);
      b.castShadow = true;
      hair.add(b);
    }
  }

  return hair;
}

function buildHatMesh(hat: HatType, accentColor: string): THREE.Group | null {
  if (hat === 'none') return null;
  const g = new THREE.Group();

  if (hat === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({ color: accentColor || '#ef4444', roughness: 0.62 });
    const crown = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.24, 0.68, 2, 0.06), capMat);
    crown.position.set(0, 0.46, -0.01);
    crown.castShadow = true;
    g.add(crown);
    const brim = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.06, 0.42, 2, 0.02), capMat);
    brim.position.set(0, 0.36, 0.34);
    brim.rotation.x = 0.08;
    brim.castShadow = true;
    g.add(brim);
  } else if (hat === 'bucket') {
    const bucketMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.78 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.28, 16), bucketMat);
    crown.position.set(0, 0.46, 0);
    crown.castShadow = true;
    g.add(crown);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.05, 16), bucketMat);
    brim.position.set(0, 0.34, 0);
    brim.castShadow = true;
    g.add(brim);
  } else if (hat === 'crown') {
    // Classic ornate gold crown with velvet cushion & colored jewels
    const goldMat = new THREE.MeshPhysicalMaterial({ color: '#fbbf24', metalness: 0.92, roughness: 0.16, clearcoat: 0.5 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.33, 0.18, 18), goldMat);
    band.position.set(0, 0.45, 0);
    g.add(band);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.028, 8, 20), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.37, 0);
    g.add(rim);
    const spikeGeo = new THREE.ConeGeometry(0.08, 0.28, 4);
    const tipGeo = new THREE.SphereGeometry(0.032, 8, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, goldMat);
      spike.position.set(Math.cos(a) * 0.29, 0.65, Math.sin(a) * 0.29);
      g.add(spike);
      const tip = new THREE.Mesh(tipGeo, goldMat);
      tip.position.set(Math.cos(a) * 0.29, 0.8, Math.sin(a) * 0.29);
      g.add(tip);
    }
    const jewelColors = ['#ef4444', '#3b82f6', '#10b981', '#ef4444', '#3b82f6', '#10b981'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 8, 8),
        new THREE.MeshStandardMaterial({ color: jewelColors[i], roughness: 0.12, emissive: jewelColors[i], emissiveIntensity: 0.35 })
      );
      gem.position.set(Math.cos(a) * 0.35, 0.45, Math.sin(a) * 0.35);
      g.add(gem);
    }
  } else if (hat === 'royal_crown') {
    // Tall imperial arched crown with crimson velvet dome, pearls & cross orb
    const goldMat = new THREE.MeshPhysicalMaterial({ color: '#f59e0b', metalness: 0.94, roughness: 0.15, clearcoat: 0.6 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.85 });
    const pearlMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.15 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.18, 20), goldMat);
    base.position.set(0, 0.44, 0);
    g.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), velvetMat);
    dome.position.set(0, 0.5, 0);
    g.add(dome);
    for (let i = 0; i < 4; i++) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.032, 8, 20, Math.PI), goldMat);
      arch.rotation.y = (i / 4) * Math.PI;
      arch.position.set(0, 0.52, 0);
      g.add(arch);
    }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), goldMat);
    orb.position.set(0, 0.9, 0);
    g.add(orb);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.035), goldMat);
    crossV.position.set(0, 1.02, 0);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.035), goldMat);
    crossH.position.set(0, 1.04, 0);
    g.add(crossV, crossH);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), pearlMat);
      pearl.position.set(Math.cos(a) * 0.37, 0.53, Math.sin(a) * 0.37);
      g.add(pearl);
    }
  } else if (hat === 'tiara') {
    // Sparkling silver/gold princess or bridal tiara
    const silverMat = new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', metalness: 0.95, roughness: 0.12, clearcoat: 0.7 });
    const crystalMat = new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#7dd3fc', emissiveIntensity: 0.45, roughness: 0.08 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 8, 20, Math.PI), silverMat);
    band.position.set(0, 0.42, 0.04);
    band.rotation.x = Math.PI * 0.35;
    g.add(band);
    for (const [tx, ty, ts] of [[-0.18, 0.5, 0.09], [-0.09, 0.55, 0.12], [0, 0.62, 0.16], [0.09, 0.55, 0.12], [0.18, 0.5, 0.09]]) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.035, ts, 4), silverMat);
      peak.position.set(tx, ty, 0.25);
      g.add(peak);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), crystalMat);
      gem.position.set(tx, ty + ts * 0.25, 0.28);
      g.add(gem);
    }
  } else if (hat === 'veil') {
    // Translucent flowing bridal veil + pearl headband
    const tulleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.52,
      roughness: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pearlMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.15 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.032, 8, 20), pearlMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.42, 0);
    g.add(band);
    // Back veil curtain draping down
    const backVeil = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.58, 1.35, 16, 1, true, Math.PI * 0.55, Math.PI * 0.9), tulleMat);
    backVeil.position.set(0, -0.22, -0.05);
    g.add(backVeil);
    // Small top puff
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), tulleMat);
    puff.position.set(0, 0.4, -0.02);
    g.add(puff);
    // Front floral pearl accents
    for (const fx of [-0.14, 0, 0.14]) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), pearlMat);
      fl.position.set(fx, 0.46, 0.31);
      g.add(fl);
    }
  } else if (hat === 'beret') {
    // Stylish tilted French beret
    const beretMat = new THREE.MeshStandardMaterial({ color: accentColor || '#be123c', roughness: 0.88 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.16, 20), beretMat);
    disc.position.set(0.06, 0.44, -0.02);
    disc.rotation.z = -0.22;
    disc.castShadow = true;
    g.add(disc);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 6), beretMat);
    stem.position.set(0.08, 0.54, -0.02);
    g.add(stem);
  } else if (hat === 'fedora') {
    // Classic sharp-brim fedora
    const hatMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.72 });
    const bandMat = new THREE.MeshStandardMaterial({ color: accentColor || '#fbbf24', roughness: 0.35 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.045, 22), hatMat);
    brim.position.set(0, 0.35, 0.02);
    brim.rotation.x = 0.05;
    brim.castShadow = true;
    g.add(brim);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.08, 18), bandMat);
    band.position.set(0, 0.41, 0);
    g.add(band);
    const crown = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.28, 0.62, 2, 0.08), hatMat);
    crown.position.set(0, 0.52, -0.01);
    crown.castShadow = true;
    g.add(crown);
  } else if (hat === 'headband') {
    // Fashion ribbon / bow headband
    const bandMat = new THREE.MeshStandardMaterial({ color: accentColor || '#ec4899', roughness: 0.5 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.042, 8, 20), bandMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.4, 0);
    g.add(band);
    for (const bx of [-0.09, 0.09]) {
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bandMat);
      bow.scale.set(1.2, 0.75, 0.65);
      bow.position.set(bx, 0.49, 0.28);
      g.add(bow);
    }
  } else if (hat === 'chef_hat') {
    // Pleated tall white baker's toque (matching the boulanger TikTok reference!)
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#faf8f5', roughness: 0.78 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.34, 0.24, 18), whiteMat);
    band.position.set(0, 0.44, 0);
    band.castShadow = true;
    g.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), whiteMat);
      puff.position.set(Math.cos(a) * 0.16, 0.66, Math.sin(a) * 0.16);
      puff.castShadow = true;
      g.add(puff);
    }
    const centerPuff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), whiteMat);
    centerPuff.position.set(0, 0.72, 0);
    centerPuff.castShadow = true;
    g.add(centerPuff);
  } else if (hat === 'bowler') {
    // Classic formal bowler hat with satin band
    const hatMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55, metalness: 0.08 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: accentColor || '#dc2626', roughness: 0.38 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.06, 20), hatMat);
    brim.position.set(0, 0.36, 0);
    brim.castShadow = true;
    g.add(brim);
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 18), ribbonMat);
    ribbon.position.set(0, 0.43, 0);
    g.add(ribbon);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.34, 18), hatMat);
    crown.position.set(0, 0.56, 0);
    crown.castShadow = true;
    g.add(crown);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
    dome.position.set(0, 0.72, 0);
    g.add(dome);
  }
  return g;
}

function buildGlassesMesh(glasses: GlassesType): THREE.Group | null {
  if (glasses === 'none') return null;
  const g = new THREE.Group();

  if (glasses === 'sunglasses') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.18, metalness: 0.65 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: '#020617', roughness: 0.08, metalness: 0.85, clearcoat: 0.9 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), frameMat);
    bridge.position.set(0, 0.36, 0.32);
    g.add(bridge);
    for (const sx of [-0.14, 0.14]) {
      const lens = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.14, 0.05, 1, 0.02), lensMat);
      lens.position.set(sx, 0.35, 0.32);
      g.add(lens);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.38), frameMat);
      temple.position.set(sx * 2.25, 0.36, 0.13);
      g.add(temple);
    }
  } else if (glasses === 'round') {
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.25, metalness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.35, roughness: 0.1 });
    for (const sx of [-0.13, 0.13]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 18), goldMat);
      rim.position.set(sx, 0.35, 0.32);
      g.add(rim);
      const pane = new THREE.Mesh(new THREE.CircleGeometry(0.085, 16), glassMat);
      pane.position.set(sx, 0.35, 0.32);
      g.add(pane);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), goldMat);
    bridge.position.set(0, 0.35, 0.32);
    g.add(bridge);
  } else if (glasses === 'aviator') {
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.22, metalness: 0.9 });
    const tintMat = new THREE.MeshPhysicalMaterial({ color: '#0f172a', roughness: 0.1, metalness: 0.8, transparent: true, opacity: 0.78 });
    for (const sx of [-0.14, 0.14]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.075, 0.03, 14), tintMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(sx, 0.34, 0.32);
      g.add(lens);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 16), goldMat);
      rim.position.set(sx, 0.34, 0.33);
      g.add(rim);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.36), goldMat);
      temple.position.set(sx * 2.25, 0.37, 0.14);
      g.add(temple);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.02), goldMat);
    topBar.position.set(0, 0.43, 0.33);
    const lowBridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.02), goldMat);
    lowBridge.position.set(0, 0.36, 0.33);
    g.add(topBar, lowBridge);
  } else if (glasses === 'cat_eye') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.25, metalness: 0.2 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.12, metalness: 0.75 });
    for (const sx of [-1, 1]) {
      const frame = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.13, 0.045, 1, 0.02), frameMat);
      frame.position.set(sx * 0.14, 0.36, 0.32);
      frame.rotation.z = sx * 0.18;
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.05), lensMat);
      lens.position.set(sx * 0.14, 0.35, 0.32);
      lens.rotation.z = sx * 0.16;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), frameMat);
      wing.position.set(sx * 0.27, 0.41, 0.32);
      g.add(frame, lens, wing);
    }
  } else if (glasses === 'square') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.3 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.28, roughness: 0.08 });
    for (const sx of [-0.14, 0.14]) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.04), frameMat);
      top.position.set(sx, 0.42, 0.32);
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.04), frameMat);
      bot.position.set(sx, 0.28, 0.32);
      const out = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.04), frameMat);
      out.position.set(sx + (sx < 0 ? -0.095 : 0.095), 0.35, 0.32);
      const inn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.04), frameMat);
      inn.position.set(sx + (sx < 0 ? 0.095 : -0.095), 0.35, 0.32);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), lensMat);
      pane.position.set(sx, 0.35, 0.32);
      g.add(top, bot, out, inn, pane);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.04), frameMat);
    bridge.position.set(0, 0.38, 0.32);
    g.add(bridge);
  } else if (glasses === 'pixel') {
    const blkMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.2 });
    const glintMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.055, 0.05), blkMat);
    topBar.position.set(0, 0.4, 0.32);
    g.add(topBar);
    for (const sx of [-0.15, 0.15]) {
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.05), blkMat);
      l1.position.set(sx, 0.35, 0.32);
      const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), blkMat);
      l2.position.set(sx, 0.3, 0.32);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.055), glintMat);
      gl.position.set(sx - 0.05, 0.36, 0.32);
      g.add(l1, l2, gl);
    }
  } else if (glasses === 'heart') {
    const pinkMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.28, metalness: 0.15 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#fda4af', transparent: true, opacity: 0.65, roughness: 0.15 });
    for (const sx of [-0.14, 0.14]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), pinkMat);
      l.scale.set(1, 1, 0.35);
      l.position.set(sx - 0.045, 0.39, 0.32);
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), pinkMat);
      r.scale.set(1, 1, 0.35);
      r.position.set(sx + 0.045, 0.39, 0.32);
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.12, 4), lensMat);
      b.rotation.x = Math.PI;
      b.scale.set(1.1, 1, 0.32);
      b.position.set(sx, 0.31, 0.32);
      g.add(l, r, b);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.025), pinkMat);
    bridge.position.set(0, 0.36, 0.32);
    g.add(bridge);
  } else if (glasses === 'visor') {
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.55,
      roughness: 0.08,
      metalness: 0.8,
      transparent: true,
      opacity: 0.86,
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 });
    const shield = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.17, 0.09, 2, 0.03), visorMat);
    shield.position.set(0, 0.36, 0.31);
    g.add(shield);
    for (const sx of [-0.33, 0.33]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.36), bandMat);
      arm.position.set(sx, 0.36, 0.14);
      g.add(arm);
    }
  }
  return g;
}

function buildHandProp(prop: PropType): THREE.Group | null {
  if (prop === 'phone') {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(0.18, 0.32, 0.04, 1, 0.01),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.25, metalness: 0.7 })
    );
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.27, 0.01),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.85 })
    );
    screen.position.z = 0.02;
    g.add(body, screen);
    g.position.set(0, -0.78, 0.22);
    g.rotation.x = -0.35;
    return g;
  }
  if (prop === 'mic') {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.04, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.45, metalness: 0.4 })
    );
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7, metalness: 0.3 })
    );
    head.position.y = 0.22;
    g.add(handle, head);
    g.position.set(0, -0.68, 0.26);
    g.rotation.x = 0.9;
    return g;
  }
  if (prop === 'bouquet') {
    const g = new THREE.Group();
    const wrapMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.75 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.8 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 10), wrapMat);
    cone.rotation.x = Math.PI;
    g.add(cone);
    const leaves = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.08, 10), leafMat);
    leaves.position.y = 0.14;
    g.add(leaves);
    const roseCols = ['#ffffff', '#fda4af', '#f43f5e', '#fef08a', '#f8fafc', '#fb7185'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 8, 8),
        new THREE.MeshStandardMaterial({ color: roseCols[i], roughness: 0.6 })
      );
      r.position.set(Math.cos(a) * 0.11, 0.21, Math.sin(a) * 0.11);
      g.add(r);
    }
    const center = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
    );
    center.position.y = 0.25;
    g.add(center);
    g.position.set(0, -0.7, 0.25);
    g.rotation.x = 0.6;
    return g;
  }
  if (prop === 'scepter') {
    const g = new THREE.Group();
    const goldMat = new THREE.MeshPhysicalMaterial({ color: '#fbbf24', metalness: 0.92, roughness: 0.18 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.95, 10), goldMat);
    rod.position.y = 0.18;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.35, roughness: 0.12 })
    );
    orb.position.y = 0.7;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 16), goldMat);
    ring.position.y = 0.7;
    g.add(rod, orb, ring);
    g.position.set(0, -0.75, 0.18);
    g.rotation.x = 0.2;
    return g;
  }
  if (prop === 'briefcase') {
    const g = new THREE.Group();
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.5, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.25 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.4, 0.14, 1, 0.03), leatherMat);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 12, Math.PI), leatherMat);
    handle.position.y = 0.2;
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.16), goldMat);
    latch.position.y = 0.1;
    g.add(body, handle, latch);
    g.position.set(0.02, -1.0, 0.05);
    g.rotation.y = Math.PI / 2;
    return g;
  }
  if (prop === 'umbrella') {
    const g = new THREE.Group();
    const shaftMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.5 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.65, side: THREE.DoubleSide });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.35, 8), shaftMat);
    shaft.position.y = 0.45;
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.36, 12, 1, true), canopyMat);
    canopy.position.y = 1.05;
    g.add(shaft, canopy);
    g.position.set(0, -0.72, 0.15);
    return g;
  }
  if (prop === 'flower') {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.5, 6),
      new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.8 })
    );
    stem.position.y = 0.15;
    const bud = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.55 })
    );
    bud.position.y = 0.42;
    g.add(stem, bud);
    g.position.set(0, -0.72, 0.22);
    g.rotation.x = 0.45;
    return g;
  }
  return null;
}

export function createCharacterRig(config: CharacterConfig, maxAnisotropy: number, index: number): CharacterRig {
  const root = new THREE.Group();
  root.position.set(config.x, 0, config.z);
  root.rotation.y = config.rotationY;
  root.scale.setScalar(config.scale);
  root.userData.characterId = config.id;

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: config.skinColor,
    roughness: 0.54,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#ffd6c4'),
    bumpMap: sharedSkinBumpTex,
    bumpScale: 0.0038,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: config.hairColor,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.55,
    clearcoat: 0.12,
    clearcoatRoughness: 0.58,
  });
  const beadMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.22, metalness: 0.78 });

  const shirtTex = createShirtTexture(
    config.shirtPattern,
    config.shirtColor,
    config.shirtAccentColor,
    maxAnisotropy,
    config.customShirtDataUrl
  );
  const shirtMat = new THREE.MeshPhysicalMaterial({
    map: shirtTex,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.82,
  });
  const bottomStyle = config.bottomStyle ?? 'pants';
  const sleeveMat =
    config.shirtPattern === 'vest'
      ? new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.84, sheen: 0.18 })
      : config.shirtPattern === 'chef'
      ? new THREE.MeshPhysicalMaterial({ color: '#faf8f5', roughness: 0.84, sheen: 0.18 })
      : config.shirtPattern === 'tank'
      ? skinMat
      : config.shirtPattern === 'mayor' ||
        config.shirtPattern === 'royal' ||
        config.shirtPattern === 'suit' ||
        config.shirtPattern === 'tuxedo' ||
        config.shirtPattern === 'blazer' ||
        config.shirtPattern === 'jacket' ||
        config.shirtPattern === 'coat' ||
        config.shirtPattern === 'hoodie' ||
        config.shirtPattern === 'polo' ||
        config.shirtPattern === 'dress' ||
        config.shirtPattern === 'wedding_dress' ||
        config.shirtPattern === 'traditional' ||
        config.shirtPattern === 'uniform'
      ? new THREE.MeshPhysicalMaterial({ color: config.shirtColor, roughness: 0.82, metalness: 0.02, sheen: 0.24 })
      : shirtMat;
  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: config.pantsColor,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.2,
    sheenRoughness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: config.shoeColor, roughness: 0.48, metalness: 0.04 });

  // Soft ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 1.18),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.58 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.022;
  root.add(shadowPlane);

  // Selection ring
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.74, 32),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.036;
  selectionRing.visible = false;
  root.add(selectionRing);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42, metalness: 0.02 });
  const soleRubberMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.82 });

  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.98, 0);

    // Tapered organic hip -> thigh -> subtle knee -> calf -> ankle
    const thighMat = bottomStyle === 'skirt' ? skinMat : pantsMat;
    const calfMat = bottomStyle === 'shorts' || bottomStyle === 'skirt' ? skinMat : pantsMat;

    const thighGeo = new THREE.CylinderGeometry(0.165, 0.125, 0.46, 16);
    const thigh = new THREE.Mesh(thighGeo, thighMat);
    thigh.position.y = -0.22;
    thigh.scale.set(1.0, 1.0, 1.06);
    thigh.castShadow = bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress';
    thigh.receiveShadow = true;
    legPivot.add(thigh);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), thighMat);
    hipCap.position.y = -0.02;
    hipCap.scale.set(1.0, 0.9, 1.06);
    legPivot.add(hipCap);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.122, 12, 10), bottomStyle === 'shorts' ? skinMat : thighMat);
    knee.position.set(0, -0.44, 0.012);
    knee.scale.set(0.98, 0.95, 1.04);
    legPivot.add(knee);

    const calfGeo = new THREE.CylinderGeometry(0.118, 0.088, 0.39, 16);
    const calf = new THREE.Mesh(calfGeo, calfMat);
    calf.position.set(0, -0.64, -0.01);
    calf.scale.set(0.98, 1.0, 1.05);
    calf.castShadow = bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress';
    calf.receiveShadow = true;
    legPivot.add(calf);

    if (bottomStyle === 'shorts') {
      const shortHem = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.022, 8, 16), pantsMat);
      shortHem.rotation.x = Math.PI / 2;
      shortHem.position.y = -0.35;
      legPivot.add(shortHem);
    } else if (bottomStyle === 'suit_pants') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.102, 0.07, 16), pantsMat);
      cuff.position.set(0, -0.78, -0.005);
      legPivot.add(cuff);
    }

    // Sock / ankle collar
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.092, 0.08, 14), whiteTrimMat);
    ankle.position.set(0, -0.82, 0.0);
    legPivot.add(ankle);

    // Sculpted modern curved sneaker (rounded toe box, curved sole, heel counter, laces)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.9, 0.06);

    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.108, 0.24, 6, 14), whiteTrimMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.06, 1.0, 0.44);
    sole.position.set(0, -0.026, 0.0);
    sole.castShadow = true;
    shoeGroup.add(sole);

    const outsole = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.23, 5, 12), soleRubberMat);
    outsole.rotation.x = Math.PI / 2;
    outsole.scale.set(1.04, 1.0, 0.19);
    outsole.position.set(0, -0.062, 0.0);
    shoeGroup.add(outsole);

    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), shoeMat);
    upper.scale.set(0.95, 0.72, 1.55);
    upper.position.set(0, 0.018, 0.01);
    upper.castShadow = true;
    shoeGroup.add(upper);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.102, 12, 10), whiteTrimMat);
    toeCap.scale.set(0.96, 0.52, 0.92);
    toeCap.position.set(0, -0.002, 0.13);
    shoeGroup.add(toeCap);

    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), shoeMat);
    heel.scale.set(0.95, 0.76, 0.72);
    heel.position.set(0, 0.026, -0.1);
    shoeGroup.add(heel);

    // Laces accents
    for (let li = 0; li < 3; li++) {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.016, 0.018), whiteTrimMat);
      lace.position.set(0, 0.072 - li * 0.014, 0.03 + li * 0.042);
      lace.rotation.x = 0.22;
      shoeGroup.add(lace);
    }

    legPivot.add(shoeGroup);
    return legPivot;
  };

  const leftLegPivot = makeLeg(-0.16);
  const rightLegPivot = makeLeg(0.16);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Pelvis / hip smoothing bridge
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 12), bottomStyle === 'skirt' ? pantsMat : pantsMat);
  pelvis.scale.set(1.16, 0.62, 0.8);
  pelvis.position.set(0, 0.99, 0);
  pelvis.castShadow = true;
  if (bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress') {
    bodyPivot.add(pelvis);
  }

  // 3D sculpted skirts & dresses attached to waist/hips
  if (bottomStyle === 'skirt') {
    const skirtProfile = [
      new THREE.Vector2(0.28, 0.52),
      new THREE.Vector2(0.35, 0.36),
      new THREE.Vector2(0.46, 0.14),
      new THREE.Vector2(0.55, 0.0),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtProfile, 24), pantsMat);
    skirt.scale.set(1.06, 1.0, 0.92);
    skirt.position.set(0, 0.54, 0);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyPivot.add(skirt);
  } else if (bottomStyle === 'dress') {
    const dressColor = config.shirtPattern === 'dress' ? config.shirtColor : config.pantsColor;
    const dressMat = new THREE.MeshPhysicalMaterial({ color: dressColor, roughness: 0.78, sheen: 0.28 });
    const dressProfile = [
      new THREE.Vector2(0.27, 0.96),
      new THREE.Vector2(0.38, 0.72),
      new THREE.Vector2(0.55, 0.42),
      new THREE.Vector2(0.7, 0.12),
      new THREE.Vector2(0.76, 0.0),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(dressProfile, 26), dressMat);
    skirt.scale.set(1.0, 1.0, 0.92);
    skirt.position.set(0, 0.08, 0);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyPivot.add(skirt);
    const hemTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.73, 0.022, 8, 28),
      new THREE.MeshStandardMaterial({ color: config.shirtAccentColor || '#fbbf24', roughness: 0.4 })
    );
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1.0, 0.92, 1.0);
    hemTrim.position.y = 0.09;
    bodyPivot.add(hemTrim);
  } else if (bottomStyle === 'wedding_dress') {
    const gownColor = config.shirtPattern === 'wedding_dress' ? config.shirtColor : config.pantsColor;
    const gownMat = new THREE.MeshPhysicalMaterial({ color: gownColor || '#fffdf7', roughness: 0.7, sheen: 0.35 });
    const tulleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.88,
      transparent: true,
      opacity: 0.56,
    });
    const sashMat = new THREE.MeshStandardMaterial({ color: config.shirtAccentColor || '#e2e8f0', roughness: 0.36 });
    const innerProfile = [
      new THREE.Vector2(0.27, 0.98),
      new THREE.Vector2(0.45, 0.72),
      new THREE.Vector2(0.72, 0.36),
      new THREE.Vector2(0.92, 0.0),
    ];
    const innerBell = new THREE.Mesh(new THREE.LatheGeometry(innerProfile, 28), gownMat);
    innerBell.position.set(0, 0.04, 0);
    innerBell.castShadow = true;
    innerBell.receiveShadow = true;
    bodyPivot.add(innerBell);
    const outerProfile = [
      new THREE.Vector2(0.3, 0.96),
      new THREE.Vector2(0.52, 0.66),
      new THREE.Vector2(0.84, 0.3),
      new THREE.Vector2(1.04, 0.0),
    ];
    const outerTulle = new THREE.Mesh(new THREE.LatheGeometry(outerProfile, 28), tulleMat);
    outerTulle.position.set(0, 0.04, 0);
    bodyPivot.add(outerTulle);
    const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.042, 8, 24), sashMat);
    waistBand.rotation.x = Math.PI / 2;
    waistBand.scale.set(1.06, 0.84, 1.0);
    waistBand.position.set(0, 1.04, 0);
    bodyPivot.add(waistBand);
    for (const bx of [-0.12, 0.12]) {
      const bowLoop = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), sashMat);
      bowLoop.scale.set(1.2, 0.68, 0.45);
      bowLoop.position.set(bx, 1.02, -0.27);
      bodyPivot.add(bowLoop);
    }
    const train = new THREE.Mesh(new RoundedBoxGeometry(1.08, 0.07, 0.72, 2, 0.03), gownMat);
    train.position.set(0, 0.04, -0.78);
    train.receiveShadow = true;
    bodyPivot.add(train);
  }

  // Sculpted tapered human torso (waist -> ribcage -> broad rounded shoulders)
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.265, 0.1),
    new THREE.Vector2(0.248, 0.28),
    new THREE.Vector2(0.288, 0.48),
    new THREE.Vector2(0.325, 0.66),
    new THREE.Vector2(0.315, 0.77),
    new THREE.Vector2(0.24, 0.84),
    new THREE.Vector2(0.12, 0.86),
    new THREE.Vector2(0.0, 0.86),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 26);
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.scale.set(1.12, 1.0, 0.74);
  torso.position.set(0, 0.96, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Subtle rounded shoulder bridge connecting torso into arms seamlessly
  const upperChest = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.48, 6, 14), sleeveMat);
  upperChest.rotation.z = Math.PI / 2;
  upperChest.scale.set(0.95, 1.0, 1.18);
  upperChest.position.set(0, 1.67, 0);
  upperChest.castShadow = true;
  bodyPivot.add(upperChest);

  // 3D sculpted outfit overlays (coat hem, royal ermine collar, mayor tricolor sash)
  if (config.shirtPattern === 'coat') {
    const coatProfile = [
      new THREE.Vector2(0.34, 0.0),
      new THREE.Vector2(0.31, 0.18),
      new THREE.Vector2(0.28, 0.36),
    ];
    const coatHem = new THREE.Mesh(
      new THREE.LatheGeometry(coatProfile, 22),
      new THREE.MeshPhysicalMaterial({ color: config.shirtColor, roughness: 0.8, sheen: 0.2 })
    );
    coatHem.scale.set(1.14, 1.0, 0.8);
    coatHem.position.set(0, 0.68, 0);
    coatHem.castShadow = true;
    bodyPivot.add(coatHem);
  } else if (config.shirtPattern === 'royal') {
    const ermineMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 });
    const collarBar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.088, 10, 22), ermineMat);
    collarBar.rotation.x = Math.PI / 2;
    collarBar.scale.set(1.22, 0.85, 1.0);
    collarBar.position.set(0, 1.78, 0);
    collarBar.castShadow = true;
    bodyPivot.add(collarBar);
    const spotMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
    for (const sx of [-0.26, -0.13, 0, 0.13, 0.26]) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), spotMat);
      spot.position.set(sx, 1.78, 0.26);
      bodyPivot.add(spot);
    }
    const capeMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.74, side: THREE.DoubleSide });
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.56, 1.38, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76), capeMat);
    cape.position.set(0, 1.08, -0.05);
    cape.castShadow = true;
    bodyPivot.add(cape);
  } else if (config.shirtPattern === 'mayor') {
    const sashGroup = new THREE.Group();
    sashGroup.position.set(0, 1.38, 0.23);
    sashGroup.rotation.z = 0.76;
    const blueStripe = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.048, 0.03), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.5 }));
    blueStripe.position.y = 0.048;
    const whiteStripe = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.048, 0.03), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }));
    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.048, 0.03), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 }));
    redStripe.position.y = -0.048;
    sashGroup.add(blueStripe, whiteStripe, redStripe);
    bodyPivot.add(sashGroup);
    const tassel = new THREE.Mesh(
      new THREE.ConeGeometry(0.058, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.25 })
    );
    tassel.position.set(0.28, 1.02, 0.24);
    bodyPivot.add(tassel);
    const chromeMat = new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', metalness: 0.95, roughness: 0.14, clearcoat: 0.5 });
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 18, Math.PI), chromeMat);
    chain.position.set(0, 1.72, 0.22);
    chain.rotation.z = Math.PI;
    bodyPivot.add(chain);
    const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.04), chromeMat);
    pendant.position.set(0, 1.5, 0.24);
    bodyPivot.add(pendant);
  }

  // Backpack accessory snugly on sculpted back
  if (config.prop === 'bag') {
    const bagMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.72 });
    const pack = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.64, 0.25, 2, 0.06), bagMat);
    pack.position.set(0, 1.4, -0.32);
    pack.castShadow = true;
    bodyPivot.add(pack);
    const pocket = new THREE.Mesh(
      new RoundedBoxGeometry(0.4, 0.26, 0.09, 1, 0.03),
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.65 })
    );
    pocket.position.set(0, 1.24, -0.46);
    bodyPivot.add(pocket);
  }

  // Tapered natural neck linking torso smoothly to head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.124, 0.26, 16), skinMat);
  neck.position.set(0, 1.88, -0.01);
  neck.castShadow = true;
  bodyPivot.add(neck);

  // Subtle shirt collar rim
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.024, 8, 20), sleeveMat);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.06, 0.9, 1.0);
  collar.position.set(0, 1.8, 0);
  bodyPivot.add(collar);

  // Fitted belt around tapered waist
  if (bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress') {
    const belt = new THREE.Mesh(
      new THREE.TorusGeometry(0.268, 0.028, 8, 26),
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4, metalness: 0.2 })
    );
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.12, 0.78, 1.0);
    belt.position.set(0, 0.99, 0);
    bodyPivot.add(belt);
    if (bottomStyle === 'suit_pants' || config.shirtPattern === 'suit' || config.shirtPattern === 'tuxedo') {
      const buckle = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.075, 0.04),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.9, roughness: 0.2 })
      );
      buckle.position.set(0, 0.99, 0.22);
      bodyPivot.add(buckle);
    }
  }

  const makeArm = (side: -1 | 1, withProp: boolean) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.415, 1.68, 0);

    // Rounded shoulder deltoid cap
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 12), sleeveMat);
    shoulder.scale.set(0.96, 1.05, 0.96);
    shoulder.castShadow = true;
    armPivot.add(shoulder);

    // Tapered upper arm
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.088, 0.34, 14), sleeveMat);
    upperArm.position.set(side * 0.012, -0.18, 0);
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearmMat =
      config.shirtPattern === 'tank' || config.shirtPattern === 'dress' || config.shirtPattern === 'wedding_dress'
        ? skinMat
        : sleeveMat;

    // Subtle elbow joint
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), forearmMat);
    elbow.position.set(side * 0.018, -0.35, -0.008);
    armPivot.add(elbow);

    // Tapered forearm
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.064, 0.3, 14), forearmMat);
    forearm.position.set(side * 0.02, -0.5, 0.012);
    forearm.rotation.x = -0.08;
    forearm.castShadow = true;
    armPivot.add(forearm);

    if (config.shirtPattern === 'suit' || config.shirtPattern === 'tuxedo' || config.shirtPattern === 'blazer') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.07, 0.055, 14), whiteTrimMat);
      cuff.position.set(side * 0.02, -0.62, 0.022);
      armPivot.add(cuff);
    }

    // Sculpted palm + rounded fingers & thumb
    const handGroup = new THREE.Group();
    handGroup.position.set(side * 0.022, -0.71, 0.032);
    const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
    wrist.position.y = 0.055;
    handGroup.add(wrist);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), skinMat);
    palm.scale.set(0.62, 1.05, 0.92);
    palm.castShadow = true;
    handGroup.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.055, 4, 8), skinMat);
    thumb.position.set(-side * 0.028, -0.01, 0.068);
    thumb.rotation.x = 0.55;
    thumb.rotation.z = side * 0.25;
    handGroup.add(thumb);

    const fingerGeo = new THREE.CapsuleGeometry(0.016, 0.06, 4, 8);
    for (let fi = -1; fi <= 1; fi++) {
      const finger = new THREE.Mesh(fingerGeo, skinMat);
      finger.position.set(side * 0.008, -0.09, fi * 0.028);
      finger.rotation.z = -side * 0.14;
      handGroup.add(finger);
    }
    armPivot.add(handGroup);

    if (withProp) {
      const pMesh = buildHandProp(config.prop);
      if (pMesh) armPivot.add(pMesh);
    }
    return armPivot;
  };

  const leftArmPivot = makeArm(-1, false);
  const rightArmPivot = makeArm(1, true);
  bodyPivot.add(leftArmPivot, rightArmPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.94, 0);
  bodyPivot.add(headPivot);

  // Lazy-cache transparent facial decal textures (open + blink) + separate mouth viseme layer
  const faceTextures: Partial<Record<ExpressionType, { open: THREE.CanvasTexture; blink: THREE.CanvasTexture }>> = {};
  const eyesOnlyTextures: Partial<Record<ExpressionType, { open: THREE.CanvasTexture; blink: THREE.CanvasTexture }>> = {};
  const mouthTextures: Partial<Record<MouthViseme, THREE.CanvasTexture>> = {};

  const getFaceTexture = (ex: ExpressionType, blink: boolean): THREE.CanvasTexture => {
    let pair = faceTextures[ex];
    if (!pair) {
      pair = {
        open: createFaceTexture(config.skinColor, ex, false, maxAnisotropy, true, true),
        blink: createFaceTexture(config.skinColor, ex, true, maxAnisotropy, true, true),
      };
      faceTextures[ex] = pair;
    }
    return blink ? pair.blink : pair.open;
  };

  const getEyesOnlyTexture = (ex: ExpressionType, blink: boolean): THREE.CanvasTexture => {
    let pair = eyesOnlyTextures[ex];
    if (!pair) {
      pair = {
        open: createFaceTexture(config.skinColor, ex, false, maxAnisotropy, true, false),
        blink: createFaceTexture(config.skinColor, ex, true, maxAnisotropy, true, false),
      };
      eyesOnlyTextures[ex] = pair;
    }
    return blink ? pair.blink : pair.open;
  };

  const getMouthTexture = (viseme: MouthViseme): THREE.CanvasTexture => {
    let tex = mouthTextures[viseme];
    if (!tex) {
      tex = createMouthVisemeTexture(viseme, maxAnisotropy);
      mouthTextures[viseme] = tex;
    }
    return tex;
  };

  const faceMaterial = new THREE.MeshStandardMaterial({
    map: getFaceTexture(config.expression, false),
    transparent: true,
    alphaTest: 0.03,
    roughness: 0.44,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mouthMaterial = new THREE.MeshStandardMaterial({
    map: getMouthTexture('rest'),
    transparent: true,
    alphaTest: 0.03,
    roughness: 0.36,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Sculpted realistic oval human head centered at (0, 0.36, 0)
  const headCenterY = 0.36;
  const head = new THREE.Mesh(createHumanHeadGeometry(), skinMat);
  head.position.y = headCenterY;
  head.castShadow = true;
  head.receiveShadow = true;
  headPivot.add(head);

  // Subtle 3D sculpted nose (bridge + soft tip + nostril wings)
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, headCenterY - 0.042, 0.305);
  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.072, 5, 10), skinMat);
  noseBridge.position.set(0, 0.028, -0.008);
  noseBridge.rotation.x = -0.34;
  noseBridge.scale.set(0.85, 1.0, 0.92);
  noseGroup.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), skinMat);
  noseTip.position.set(0, -0.012, 0.016);
  noseTip.scale.set(1.08, 0.84, 0.96);
  noseTip.castShadow = true;
  noseGroup.add(noseTip);
  for (const sx of [-0.026, 0.026]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), skinMat);
    wing.position.set(sx, -0.022, -0.002);
    wing.scale.set(1.0, 0.8, 0.9);
    noseGroup.add(wing);
  }
  headPivot.add(noseGroup);

  // 3D sculpted left & right ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), skinMat);
    ear.position.set(side * 0.278, headCenterY - 0.01, -0.02);
    ear.scale.set(0.38, 1.08, 0.72);
    ear.rotation.y = side * -0.18;
    ear.castShadow = true;
    headPivot.add(ear);
  }

  // Exact curved facial decal patch hugging the sculpted oval face (eyes/brows/blush + resting mouth)
  const faceDecal = new THREE.Mesh(createHeadPatchGeometry(0.0045), faceMaterial);
  faceDecal.position.y = headCenterY;
  headPivot.add(faceDecal);

  // Dedicated curved mouth viseme overlay whose pivot is centered EXACTLY on the mouth for drift-free lip-sync scaling
  const mouthAnchorLocal = evalHumanHeadPoint(0, -0.38, 0.0075);
  const mouthDecal = new THREE.Mesh(createHeadPatchGeometry(0.0075, mouthAnchorLocal), mouthMaterial);
  mouthDecal.position.set(mouthAnchorLocal.x, headCenterY + mouthAnchorLocal.y, mouthAnchorLocal.z);
  mouthDecal.visible = false;
  headPivot.add(mouthDecal);

  // Organic contoured hair & optional hat / glasses
  const hairGroup = buildHairMesh(config.hairStyle, hairMat, beadMat);
  hairGroup.position.y = headCenterY;
  headPivot.add(hairGroup);

  const hatGroup = buildHatMesh(config.hat, config.shirtAccentColor || config.shirtColor);
  if (hatGroup) {
    hatGroup.position.y = headCenterY + 0.032;
    headPivot.add(hatGroup);
  }

  const glassesGroup = buildGlassesMesh(config.glasses);
  if (glassesGroup) {
    glassesGroup.position.y = 0.01;
    headPivot.add(glassesGroup);
  }

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 2.72, 0.86),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.y = 1.36;
  hitbox.userData.pickType = 'character';
  hitbox.userData.characterId = config.id;
  hitbox.layers.set(1);
  root.add(hitbox);

  return {
    id: config.id,
    config,
    root,
    bodyPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    selectionRing,
    faceMaterial,
    mouthMaterial,
    mouthDecal,
    faceTextures,
    eyesOnlyTextures,
    mouthTextures,
    getFaceTexture,
    getEyesOnlyTexture,
    getMouthTexture,
    hitbox,
    phaseOffset: index * 1.15,
    bounceVelocity: 0,
    bounceHeight: 0,
    waveBoost: 0,
  };
}

export function disposeCharacterRig(rig: CharacterRig) {
  const texSet = new Set<THREE.Texture>();
  Object.values(rig.faceTextures).forEach((pair) => {
    if (!pair) return;
    pair.open.dispose();
    pair.blink.dispose();
    texSet.add(pair.open);
    texSet.add(pair.blink);
  });
  Object.values(rig.eyesOnlyTextures).forEach((pair) => {
    if (!pair) return;
    pair.open.dispose();
    pair.blink.dispose();
    texSet.add(pair.open);
    texSet.add(pair.blink);
  });
  Object.values(rig.mouthTextures).forEach((tex) => {
    if (!tex) return;
    tex.dispose();
    texSet.add(tex);
  });
  rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (
          m instanceof THREE.MeshStandardMaterial &&
          m.map &&
          !texSet.has(m.map) &&
          m.map !== sharedContactShadowTex &&
          m.map !== sharedSkinBumpTex
        ) {
          m.map.dispose();
        }
        m.dispose();
      }
    }
  });
}

export function createMinibus(): MinibusRig {
  const root = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.32, metalness: 0.14 });
  const blueMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.34, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.1, metalness: 0.65 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.88, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.85 });
  const headlights = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.5, roughness: 0.2 });
  const taillights = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.4, roughness: 0.25 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 6.2),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.6 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const lower = new THREE.Mesh(new RoundedBoxGeometry(2.35, 1.45, 4.9, 2, 0.08), yellowMat);
  lower.position.set(0, 1.25, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  root.add(lower);

  const upper = new THREE.Mesh(new RoundedBoxGeometry(2.3, 1.15, 4.75, 2, 0.08), yellowMat);
  upper.position.set(0, 2.38, -0.05);
  upper.castShadow = true;
  root.add(upper);

  const roof = new THREE.Mesh(new RoundedBoxGeometry(2.38, 0.26, 4.86, 2, 0.06), blueMat);
  roof.position.set(0, 3.0, -0.04);
  roof.castShadow = true;
  root.add(roof);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 4.96), blueMat);
  stripe.position.set(0, 1.25, 0);
  root.add(stripe);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.92, 0.1), glassMat);
  windshield.position.set(0, 2.4, 2.34);
  root.add(windshield);

  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.85, 0.1), glassMat);
  rearWin.position.set(0, 2.4, -2.42);
  root.add(rearWin);

  for (let side = -1; side <= 1; side += 2) {
    for (let z = -1.4; z <= 1.2; z += 1.3) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 1.05), glassMat);
      sw.position.set(side * 1.14, 2.4, z);
      root.add(sw);
    }
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.14), rubberMat);
    mirror.position.set(side * 1.28, 2.08, 1.9);
    root.add(mirror);
  }

  const bumper = new THREE.Mesh(new RoundedBoxGeometry(2.42, 0.32, 0.26, 2, 0.04), blueMat);
  bumper.position.set(0, 0.72, 2.48);
  root.add(bumper);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.36, 0.12), rubberMat);
  grille.position.set(0, 1.12, 2.45);
  root.add(grille);

  for (const sx of [-0.78, 0.78]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.12), headlights);
    hl.position.set(sx, 1.12, 2.46);
    root.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.1), taillights);
    tl.position.set(sx, 1.28, -2.46);
    root.add(tl);
  }

  const wheels: THREE.Object3D[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.32, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.35, 12);
  hubGeo.rotateZ(Math.PI / 2);

  for (const [wx, wz] of [[-1.12, 1.48], [1.12, 1.48], [-1.12, -1.42], [1.12, -1.42]]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, 0.48, wz);
    const tire = new THREE.Mesh(wheelGeo, rubberMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    wPivot.add(tire, hub);
    root.add(wPivot);
    wheels.push(wPivot);
  }

  const busHitbox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 5.2), new THREE.MeshBasicMaterial({ visible: false }));
  busHitbox.position.y = 1.6;
  busHitbox.userData.pickType = 'bus';
  busHitbox.layers.set(1);
  root.add(busHitbox);

  return { root, wheels, headlights, hornFlash: 0, angle: 0 };
}

export function createMotoTaxi(): VehicleRig {
  const root = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.32, metalness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#8d5836', roughness: 0.7 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.78 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.28, metalness: 0.2 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 2.7),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const frame = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.52, 1.55, 2, 0.06), redMat);
  frame.position.set(0, 0.72, 0);
  frame.castShadow = true;
  root.add(frame);

  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.16, 1.05, 1, 0.04), darkMat);
  seat.position.set(0, 1.02, -0.15);
  root.add(seat);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), chromeMat);
  handle.position.set(0, 1.24, 0.58);
  root.add(handle);

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.9 })
  );
  lamp.position.set(0, 1.06, 0.84);
  root.add(lamp);

  // Rider silhouette
  const riderTorso = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.68, 0.36, 2, 0.05), jacketMat);
  riderTorso.position.set(0, 1.44, -0.12);
  riderTorso.rotation.x = 0.14;
  riderTorso.castShadow = true;
  root.add(riderTorso);

  const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), helmetMat);
  riderHead.position.set(0, 1.98, -0.02);
  riderHead.castShadow = true;
  root.add(riderHead);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.14), skinMat);
  visor.position.set(0, 1.96, 0.16);
  root.add(visor);

  // Wheels
  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.16, 14);
  wGeo.rotateZ(Math.PI / 2);
  for (const wz of [-0.74, 0.74]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(0, 0.38, wz);
    const tire = new THREE.Mesh(wGeo, darkMat);
    tire.castShadow = true;
    wPivot.add(tire);
    root.add(wPivot);
    wheels.push(wPivot);
  }

  return { root, wheels, angle: 2.3 };
}

export function createSedanCar(): VehicleRig {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.28, metalness: 0.35 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.7 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.88 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.5 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 4.9),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const lower = new THREE.Mesh(new RoundedBoxGeometry(2.05, 0.82, 4.2, 2, 0.08), bodyMat);
  lower.position.set(0, 0.78, 0);
  lower.castShadow = true;
  root.add(lower);

  const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.76, 0.72, 2.35, 2, 0.08), roofMat);
  cabin.position.set(0, 1.48, -0.15);
  cabin.castShadow = true;
  root.add(cabin);

  const win = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.48, 1.85), glassMat);
  win.position.set(0, 1.46, -0.15);
  root.add(win);

  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.1), headMat);
    hl.position.set(sx, 0.82, 2.09);
    root.add(hl);
  }

  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.24, 14);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.0, 1.28], [1.0, 1.28], [-1.0, -1.24], [1.0, -1.24]]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, 0.38, wz);
    const tire = new THREE.Mesh(wGeo, rubberMat);
    tire.castShadow = true;
    wPivot.add(tire);
    root.add(wPivot);
    wheels.push(wPivot);
  }

  return { root, wheels, angle: 4.1 };
}

function createTaperedBranchGeometry(
  curve: THREE.CatmullRomCurve3,
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 16,
  radialSegments = 8
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);
    // Subtle organic flare at trunk base
    const flare = radiusStart > 0.16 && t < 0.16 ? (1 - t / 0.16) * 0.08 : 0;
    const r = radius + flare;

    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(a);
      const cos = -Math.cos(a);
      v.x = p.x + r * (cos * N.x + sin * B.x);
      v.y = p.y + r * (cos * N.y + sin * B.y);
      v.z = p.z + r * (cos * N.z + sin * B.z);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegments, t * 2.4);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createArchedFrondGeometry(length: number, width: number): THREE.BufferGeometry {
  const segL = 10;
  const segW = 2;
  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  // Shift base to origin extending outward along +Z, then curve gracefully downward like a real palm blade
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, length / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(z / length, 0, 1);
    const archY = Math.sin(t * Math.PI * 0.68) * 0.62 - t * t * 1.18;
    const vFold = Math.abs(x) * 0.24;
    pos.setY(i, archY - vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

function createOrganicFoliageGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump =
      1.0 +
      Math.sin(x * 2.9 + seed) * 0.1 +
      Math.cos(y * 3.1 + seed * 1.3) * 0.09 +
      Math.sin(z * 2.7 - seed * 0.7) * 0.1;
    pos.setXYZ(i, x * bump, y * bump * 0.88, z * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildRealisticPalmTree(
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  height: number,
  seed = 1
): THREE.Group {
  const tree = new THREE.Group();
  const leanX = Math.sin(seed * 1.7) * 0.45 + 0.35;
  const leanZ = Math.cos(seed * 1.3) * 0.28;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.28, height * 0.32, leanZ * 0.25),
    new THREE.Vector3(leanX * 0.72, height * 0.68, leanZ * 0.68),
    new THREE.Vector3(leanX, height, leanZ),
  ]);
  const trunk = new THREE.Mesh(createTaperedBranchGeometry(trunkCurve, 0.26, 0.125, 18, 10), trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(leanX, height - 0.08, leanZ);

  // Small cluster of coconuts nestled beneath the fronds
  const coconutMat = new THREE.MeshStandardMaterial({ color: '#5c3a1e', roughness: 0.82 });
  const coconutGeo = new THREE.SphereGeometry(0.11, 8, 8);
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + seed;
    const nut = new THREE.Mesh(coconutGeo, coconutMat);
    nut.position.set(Math.cos(a) * 0.16, -0.14, Math.sin(a) * 0.16);
    crown.add(nut);
  }

  // Two layered rings of arched feathered alpha-cutout palm fronds
  const frondGeo = createArchedFrondGeometry(2.65, 1.08);
  const innerFrondGeo = createArchedFrondGeometry(2.15, 0.94);

  const outerCount = 7;
  for (let i = 0; i < outerCount; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / outerCount) * Math.PI * 2 + (seed % 1) * 0.5;
    pivot.rotation.x = 0.08 + (i % 2) * 0.12;
    const blade = new THREE.Mesh(frondGeo, frondMat);
    blade.castShadow = true;
    pivot.add(blade);
    crown.add(pivot);
  }
  const innerCount = 4;
  for (let i = 0; i < innerCount; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / innerCount) * Math.PI * 2 + 0.42;
    pivot.rotation.x = -0.36 - (i % 2) * 0.08;
    const blade = new THREE.Mesh(innerFrondGeo, frondMat);
    blade.castShadow = true;
    pivot.add(blade);
    crown.add(pivot);
  }

  tree.add(crown);
  tree.userData.crown = crown;
  return tree;
}

export function buildRealisticShadeTree(
  barkMat: THREE.Material,
  canopyMat: THREE.Material,
  highlightMat: THREE.Material,
  scale = 1,
  seed = 1
): THREE.Group {
  const tree = new THREE.Group();

  // Slightly curved organic trunk with flared root base
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(Math.sin(seed) * 0.08, 0.85, Math.cos(seed) * 0.06),
    new THREE.Vector3(Math.sin(seed * 1.4) * 0.14, 1.95, Math.cos(seed * 1.2) * 0.1),
  ]);
  const trunk = new THREE.Mesh(createTaperedBranchGeometry(curve, 0.25, 0.14, 12, 10), barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // 4 forked natural secondary branches cradling layered foliage puffs
  const branchTips: THREE.Vector3[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + seed * 0.6;
    const tx = Math.cos(a) * (0.68 + (i % 2) * 0.22);
    const tz = Math.sin(a) * (0.68 + (i % 2) * 0.18);
    const ty = 2.65 + (i % 2) * 0.28;
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.sin(seed * 1.4) * 0.08, 1.55 + (i % 2) * 0.18, Math.cos(seed * 1.2) * 0.06),
      new THREE.Vector3(tx * 0.52, 2.25, tz * 0.52),
      new THREE.Vector3(tx, ty, tz),
    ]);
    const branch = new THREE.Mesh(createTaperedBranchGeometry(bCurve, 0.11, 0.045, 8, 7), barkMat);
    branch.castShadow = true;
    tree.add(branch);
    branchTips.push(new THREE.Vector3(tx, ty, tz));
  }

  // Layered organic canopy clusters with subtle tint contrast
  const mainCluster = new THREE.Mesh(createOrganicFoliageGeometry(1.12, seed), canopyMat);
  mainCluster.position.set(0, 3.22, 0);
  mainCluster.castShadow = true;
  mainCluster.receiveShadow = true;
  tree.add(mainCluster);

  branchTips.forEach((tip, idx) => {
    const puff = new THREE.Mesh(
      createOrganicFoliageGeometry(0.76 + (idx % 2) * 0.16, seed + idx * 1.9),
      idx % 2 === 0 ? highlightMat : canopyMat
    );
    puff.position.set(tip.x * 1.08, tip.y + 0.16, tip.z * 1.08);
    puff.castShadow = true;
    puff.receiveShadow = true;
    tree.add(puff);
  });

  // Sun-kissed top crown cluster for natural volume
  const topCrown = new THREE.Mesh(createOrganicFoliageGeometry(0.84, seed + 5.1), highlightMat);
  topCrown.position.set(0.12, 3.88, -0.08);
  topCrown.castShadow = true;
  tree.add(topCrown);

  tree.scale.setScalar(scale);
  return tree;
}

function createUtilityPole(woodMat: THREE.Material, metalMat: THREE.Material, lampMat: THREE.MeshStandardMaterial): THREE.Group {
  const pole = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.6, 8), woodMat);
  post.position.y = 3.8;
  post.castShadow = true;
  pole.add(post);

  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), woodMat);
  crossbar.position.set(0, 7.1, 0);
  crossbar.castShadow = true;
  pole.add(crossbar);

  for (const ix of [-0.85, 0, 0.85]) {
    const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 6), metalMat);
    ins.position.set(ix, 7.26, 0);
    pole.add(ins);
  }

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.08), metalMat);
  arm.position.set(0.58, 6.25, 0);
  pole.add(arm);

  const bulb = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.14, 0.26, 1, 0.03), lampMat);
  bulb.position.set(1.05, 6.18, 0);
  pole.add(bulb);

  return pole;
}

export function createEnvironment(preset: ScenePresetId, maxAnisotropy: number): EnvironmentRig {
  const root = new THREE.Group();
  const disposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];
  const palmCrowns: THREE.Object3D[] = [];
  const fountainJets: THREE.Mesh[] = [];
  const lampLights: THREE.MeshStandardMaterial[] = [];

  const track = <T extends THREE.Texture | THREE.Material | THREE.BufferGeometry>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const roadTex = track(createRoadTexture(maxAnisotropy));
  const crosswalkTex = track(createCrosswalkTexture(maxAnisotropy));
  const sidewalkTex = track(createSidewalkTexture(maxAnisotropy));
  const grassTex = track(createGrassTexture(maxAnisotropy));
  const waterTex = track(createWaterTexture(maxAnisotropy));

  const outerGroundMat = track(
    new THREE.MeshStandardMaterial({
      color: preset === 'lagune' ? '#e7d5a8' : preset === 'marche' ? '#cbd5e1' : '#d6d3c4',
      roughness: 0.94,
    })
  );
  const outerGround = new THREE.Mesh(track(new THREE.PlaneGeometry(260, 260)), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  outerGround.receiveShadow = true;
  root.add(outerGround);

  const roadMat = track(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88, metalness: 0.04 }));
  const mainRoad = new THREE.Mesh(track(new THREE.PlaneGeometry(11.6, 120)), roadMat);
  mainRoad.rotation.x = -Math.PI / 2;
  mainRoad.position.set(0, 0, -24);
  mainRoad.receiveShadow = true;
  root.add(mainRoad);

  const crossRoad = new THREE.Mesh(track(new THREE.PlaneGeometry(110, 9.6)), roadMat);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, -0.01, -13);
  crossRoad.receiveShadow = true;
  root.add(crossRoad);

  const crosswalkMat = track(
    new THREE.MeshStandardMaterial({
      map: crosswalkTex,
      roughness: 0.84,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const crosswalk = new THREE.Mesh(track(new THREE.PlaneGeometry(11.2, 5.2)), crosswalkMat);
  crosswalk.rotation.x = -Math.PI / 2;
  crosswalk.position.set(0, 0.015, 4.9);
  crosswalk.receiveShadow = true;
  root.add(crosswalk);

  const sidewalkMat = track(new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.85 }));
  for (const sx of [-9.5, 9.5]) {
    const sw = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 0.16, 110)), sidewalkMat);
    sw.position.set(sx, 0.08, -22);
    sw.receiveShadow = true;
    root.add(sw);
  }

  let fountainWater: THREE.Mesh | undefined;
  const curbMat = track(new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.72, metalness: 0.04 }));
  const grassMat = track(new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 }));
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      map: waterTex,
      color: '#38bdf8',
      roughness: 0.12,
      metalness: 0.15,
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
    })
  );
  const goldMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#f5b31a', roughness: 0.2, metalness: 0.92, clearcoat: 0.4 })
  );

  if (preset === 'lagune') {
    const lagoon = new THREE.Mesh(track(new THREE.CylinderGeometry(16, 16, 0.18, 40)), waterMat);
    lagoon.position.set(0, 0.09, -22);
    lagoon.receiveShadow = true;
    root.add(lagoon);
    fountainWater = lagoon;

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(16, 0.45, 10, 40)), curbMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.2, -22);
    root.add(rim);
  }

  const roundabout = new THREE.Group();
  roundabout.position.set(0, 0, -13);

  const outerCurb = new THREE.Mesh(track(new THREE.CylinderGeometry(6.2, 6.4, 0.32, 36)), curbMat);
  outerCurb.position.y = 0.16;
  outerCurb.receiveShadow = true;
  roundabout.add(outerCurb);

  const lawn = new THREE.Mesh(track(new THREE.CylinderGeometry(5.65, 5.75, 0.42, 36)), grassMat);
  lawn.position.y = 0.22;
  lawn.receiveShadow = true;
  roundabout.add(lawn);

  const flowerColors = ['#fbbf24', '#fb7185', '#f472b6', '#fde047', '#fb923c', '#f8fafc'];
  const flowerGeo = track(new THREE.SphereGeometry(0.46, 14, 12));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.25;
    const r = 4.65;
    const fMat = track(new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length], roughness: 0.65 }));
    const bush = new THREE.Mesh(flowerGeo, fMat);
    bush.position.set(Math.cos(a) * r, 0.52, Math.sin(a) * r);
    bush.scale.set(1.0 + (i % 3) * 0.15, 0.85, 1.0);
    bush.castShadow = true;
    roundabout.add(bush);
  }

  const basinRim = new THREE.Mesh(track(new THREE.TorusGeometry(3.45, 0.28, 10, 32)), curbMat);
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 0.56;
  roundabout.add(basinRim);

  const fWater = new THREE.Mesh(track(new THREE.CylinderGeometry(3.38, 3.38, 0.22, 32)), waterMat);
  fWater.position.y = 0.5;
  roundabout.add(fWater);
  if (!fountainWater) fountainWater = fWater;

  const jetMat = track(
    new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.72,
      roughness: 0.1,
      emissive: '#7dd3fc',
      emissiveIntensity: 0.35,
    })
  );
  const jetGeo = track(new THREE.ConeGeometry(0.24, 1.6, 10));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const jet = new THREE.Mesh(jetGeo, jetMat);
    jet.position.set(Math.cos(a) * 1.9, 1.15, Math.sin(a) * 1.9);
    roundabout.add(jet);
    fountainJets.push(jet);
  }

  const pedBase = new THREE.Mesh(track(new RoundedBoxGeometry(2.5, 0.7, 2.5, 2, 0.06)), curbMat);
  pedBase.position.y = 0.85;
  pedBase.castShadow = true;
  roundabout.add(pedBase);

  const pedCol = new THREE.Mesh(track(new RoundedBoxGeometry(1.75, 2.4, 1.75, 2, 0.05)), curbMat);
  pedCol.position.y = 2.35;
  pedCol.castShadow = true;
  roundabout.add(pedCol);

  const statue = new THREE.Group();
  statue.position.y = 3.55;
  const sLegs = new THREE.Mesh(track(new RoundedBoxGeometry(0.85, 1.45, 0.55, 2, 0.04)), goldMat);
  sLegs.position.y = 0.72;
  sLegs.castShadow = true;
  statue.add(sLegs);
  const sTorso = new THREE.Mesh(track(new RoundedBoxGeometry(0.92, 1.25, 0.6, 2, 0.05)), goldMat);
  sTorso.position.y = 2.02;
  sTorso.castShadow = true;
  statue.add(sTorso);
  const sHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 16, 14)), goldMat);
  sHead.position.y = 3.05;
  sHead.castShadow = true;
  statue.add(sHead);
  const raisedArm = new THREE.Mesh(track(new RoundedBoxGeometry(0.32, 1.45, 0.32, 2, 0.04)), goldMat);
  raisedArm.position.set(0.68, 2.95, 0.15);
  raisedArm.rotation.z = -0.68;
  raisedArm.castShadow = true;
  statue.add(raisedArm);
  roundabout.add(statue);

  const fountainHit = new THREE.Mesh(
    track(new THREE.CylinderGeometry(3.8, 3.8, 4.5, 12)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  fountainHit.position.y = 2.2;
  fountainHit.userData.pickType = 'fountain';
  fountainHit.layers.set(1);
  roundabout.add(fountainHit);

  root.add(roundabout);

  const barkTex = track(createBarkTexture(maxAnisotropy));
  const barkBumpTex = track(createBarkBumpTexture(maxAnisotropy));
  const palmBarkTex = track(createPalmBarkTexture(maxAnisotropy));
  const palmFrondTex = track(createPalmFrondTexture(maxAnisotropy));
  const canopyBaseHex = preset === 'marche' ? '#db2777' : '#2e8b57';
  const canopyHighlightHex = preset === 'marche' ? '#f472b6' : '#5cb85c';
  const canopyTex = track(createLeafCanopyTexture(canopyBaseHex, canopyHighlightHex, maxAnisotropy));

  const woodMat = track(
    new THREE.MeshStandardMaterial({
      map: barkTex,
      bumpMap: barkBumpTex,
      bumpScale: 0.045,
      roughness: 0.94,
    })
  );
  const palmTrunkMat = track(
    new THREE.MeshStandardMaterial({
      map: palmBarkTex,
      bumpMap: barkBumpTex,
      bumpScale: 0.05,
      roughness: 0.92,
    })
  );
  const metalMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.72 }));
  const leafMat = track(
    new THREE.MeshStandardMaterial({
      map: palmFrondTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.74,
    })
  );
  const shadeCanopyMat = track(
    new THREE.MeshStandardMaterial({
      map: canopyTex,
      roughness: 0.86,
    })
  );
  const shadeHighlightMat = track(
    new THREE.MeshStandardMaterial({
      map: canopyTex,
      color: preset === 'marche' ? '#fbcfe8' : '#d9f99d',
      roughness: 0.82,
    })
  );
  const lampMat = track(new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.2, roughness: 0.3 }));
  lampLights.push(lampMat);

  for (let side = -1; side <= 1; side += 2) {
    const poleX = side * 6.55;
    for (let z = 6; z >= -52; z -= 11.5) {
      if (Math.abs(z + 13) < 4.5) continue;
      const pole = createUtilityPole(woodMat, metalMat, lampMat);
      pole.position.set(poleX, 0.16, z);
      if (side === 1) pole.rotation.y = Math.PI;
      root.add(pole);

      const shadeTree = buildRealisticShadeTree(
        woodMat,
        shadeCanopyMat,
        shadeHighlightMat,
        0.86 + (Math.abs(z) % 3) * 0.12,
        side * 1.7 + z * 0.35
      );
      shadeTree.position.set(side * 8.6, 0.16, z + 3.2);
      shadeTree.rotation.y = z * 0.7 + side;
      root.add(shadeTree);

      const palm = buildRealisticPalmTree(
        palmTrunkMat,
        leafMat,
        6.2 + (Math.abs(z) % 2) * 1.1,
        side * 2.1 + z * 0.25
      );
      palm.position.set(side * 10.6, 0.16, z - 2.4);
      palm.rotation.y = z * 0.4;
      root.add(palm);
      if (palm.userData.crown) palmCrowns.push(palm.userData.crown as THREE.Object3D);
    }

    const wireMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.4 }));
    for (const offset of [-0.75, 0.75]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(poleX + offset, 7.25, 6),
        new THREE.Vector3(poleX + offset, 6.65, -8),
        new THREE.Vector3(poleX + offset, 7.25, -26),
        new THREE.Vector3(poleX + offset, 6.7, -42),
      ]);
      root.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 24, 0.028, 4, false)), wireMat));
    }
  }

  const bldgConfigs = [
    { x: -15.5, z: 2, w: 6.5, h: 6.4, d: 8.5, wall: '#bbf7d0', awning: ['#16a34a', '#ffffff'], sign: 'GROCERY' },
    { x: -16.0, z: -26, w: 7.2, h: 8.2, d: 9.5, wall: '#fde68a', awning: ['#f97316', '#fef3c7'], sign: 'BOULANGERIE' },
    { x: -15.2, z: -39, w: 6.8, h: 7.0, d: 8.2, wall: '#fed7aa', awning: ['#ef4444', '#ffffff'], sign: 'MARCHÉ' },
    { x: 15.5, z: 1.5, w: 6.8, h: 6.6, d: 8.5, wall: '#fecdd3', awning: ['#e11d48', '#ffffff'], sign: 'SALON' },
    { x: 16.0, z: -25.5, w: 7.2, h: 8.8, d: 9.2, wall: '#e0f2fe', awning: ['#0284c7', '#facc15'], sign: 'PHARMACIE' },
    { x: 15.4, z: -39, w: 7.0, h: 7.4, d: 8.8, wall: '#ddd6fe', awning: ['#7c3aed', '#fbbf24'], sign: 'PALAIS' },
  ];
  const windowMat = track(
    new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#38bdf8', emissiveIntensity: 0.08, roughness: 0.2, metalness: 0.5 })
  );
  lampLights.push(windowMat);

  for (const b of bldgConfigs) {
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z);
    const faceSign = b.x < 0 ? 1 : -1;
    const body = new THREE.Mesh(
      track(new RoundedBoxGeometry(b.w, b.h, b.d, 1, 0.06)),
      track(new THREE.MeshStandardMaterial({ color: b.wall, roughness: 0.85 }))
    );
    body.position.y = b.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(
      track(new THREE.BoxGeometry(b.w + 0.35, 0.38, b.d + 0.35)),
      track(new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.72 }))
    );
    roof.position.y = b.h + 0.15;
    g.add(roof);
    const awningTex = track(createAwningTexture(b.awning[0], b.awning[1], maxAnisotropy));
    const awning = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.1, 0.18, b.d - 1.4)),
      track(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 }))
    );
    awning.position.set(faceSign * (b.w / 2 + 0.85), 3.05, 0);
    awning.rotation.z = faceSign * -0.28;
    awning.castShadow = true;
    g.add(awning);
    const signTex = track(createSignTexture(b.sign, b.awning[0], '#ffffff', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.14, 0.85, 3.8)),
      track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 }))
    );
    sign.position.set(faceSign * (b.w / 2 + 0.08), 4.05, 0);
    g.add(sign);
    for (const wz of [-2.2, 0, 2.2]) {
      const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 1.35, 1.25)), windowMat);
      win.position.set(faceSign * (b.w / 2 + 0.06), b.h - 1.65, wz);
      g.add(win);
      // White window frame border + flower planter box with colorful blooms
      const sill = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.32, 0.2, 1.42)),
        track(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 }))
      );
      sill.position.set(faceSign * (b.w / 2 + 0.16), b.h - 2.38, wz);
      g.add(sill);
      const bloomColors = ['#facc15', '#fb7185', '#f472b6'];
      for (let bi = -1; bi <= 1; bi++) {
        const bloom = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.13, 8, 6)),
          track(new THREE.MeshStandardMaterial({ color: bloomColors[(bi + 1) % 3], roughness: 0.65 }))
        );
        bloom.position.set(faceSign * (b.w / 2 + 0.2), b.h - 2.22, wz + bi * 0.36);
        g.add(bloom);
      }
    }
    if (preset === 'marche') {
      const stall = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.6, 0.9, 2.4)),
        track(new THREE.MeshStandardMaterial({ color: b.awning[0], roughness: 0.72 }))
      );
      stall.position.set(faceSign * (b.w / 2 + 1.5), 0.55, 0);
      stall.castShadow = true;
      g.add(stall);
    }
    root.add(g);
  }

  // Cheerful waving flag next to roundabout (matching viral TikTok city squares!)
  const flagGroup = new THREE.Group();
  flagGroup.position.set(4.5, 0.3, -13);
  const flagPole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.08, 0.1, 8.2, 10)),
    metalMat
  );
  flagPole.position.y = 4.1;
  flagGroup.add(flagPole);
  const flagFinial = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 10, 8)), goldMat);
  flagFinial.position.y = 8.28;
  flagGroup.add(flagFinial);
  const flagCanvas = document.createElement('canvas');
  flagCanvas.width = 256;
  flagCanvas.height = 160;
  const fctx = flagCanvas.getContext('2d')!;
  fctx.fillStyle = '#0284c7';
  fctx.fillRect(0, 0, 256, 160);
  fctx.strokeStyle = '#facc15';
  fctx.lineWidth = 34;
  fctx.beginPath();
  fctx.moveTo(0, 160);
  fctx.lineTo(256, 0);
  fctx.stroke();
  fctx.strokeStyle = '#dc2626';
  fctx.lineWidth = 20;
  fctx.beginPath();
  fctx.moveTo(0, 160);
  fctx.lineTo(256, 0);
  fctx.stroke();
  fctx.fillStyle = '#facc15';
  fctx.beginPath();
  fctx.arc(46, 44, 20, 0, Math.PI * 2);
  fctx.fill();
  const flagTex = track(new THREE.CanvasTexture(flagCanvas));
  flagTex.colorSpace = THREE.SRGBColorSpace;
  const flagBanner = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.2, 1.9, 6, 1)),
    track(new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.65 }))
  );
  flagBanner.position.set(1.6, 7.15, 0);
  flagGroup.add(flagBanner);
  root.add(flagGroup);

  // Pastel distant skyline buildings for lively depth
  const farColors = ['#bae6fd', '#fde68a', '#fecdd3', '#bbf7d0', '#ddd6fe', '#fed7aa'];
  [
    [-22, -62, 10, 14, 8], [-8, -68, 12, 18, 9], [8, -66, 11, 15, 8],
    [24, -60, 13, 19, 9], [-36, -54, 14, 11, 10], [36, -52, 15, 12, 10],
  ].forEach(([fx, fz, fw, fh, fd], idx) => {
    const tower = new THREE.Mesh(
      track(new THREE.BoxGeometry(fw, fh, fd)),
      track(new THREE.MeshStandardMaterial({ color: farColors[idx % farColors.length], roughness: 0.88 }))
    );
    tower.position.set(fx, fh / 2, fz);
    root.add(tower);
  });

  // Iconic distant snow-capped mountain peak silhouette (matching Screenshot_20261225_001507!)
  const mtnGroup = new THREE.Group();
  mtnGroup.position.set(-28, 0, -94);
  const mtnBase = new THREE.Mesh(
    track(new THREE.ConeGeometry(28, 38, 7)),
    track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.95 }))
  );
  mtnBase.position.y = 19;
  mtnGroup.add(mtnBase);
  const snowCap = new THREE.Mesh(
    track(new THREE.ConeGeometry(12.2, 16.5, 7)),
    track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.72 }))
  );
  snowCap.position.y = 30.2;
  mtnGroup.add(snowCap);
  root.add(mtnGroup);

  const hillRight = new THREE.Mesh(
    track(new THREE.SphereGeometry(24, 16, 12)),
    track(new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.95 }))
  );
  hillRight.scale.set(1.6, 0.45, 0.8);
  hillRight.position.set(32, -1, -86);
  root.add(hillRight);

  return {
    root,
    fountainWater,
    fountainJets,
    lampLights,
    palmCrowns,
    update: (time: number) => {
      flagBanner.rotation.y = Math.sin(time * 2.8) * 0.16;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
