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
  createContactShadowTexture,
  createCrosswalkTexture,
  createFaceTexture,
  createGrassTexture,
  createMouthVisemeTexture,
  createRoadTexture,
  createShirtTexture,
  createSidewalkTexture,
  createSignTexture,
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

function buildHairMesh(style: HairStyle, hairMat: THREE.Material, beadMat: THREE.Material): THREE.Group {
  const hair = new THREE.Group();

  if (style === 'afro') {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), hairMat);
    crown.position.set(0, 0.24, -0.02);
    crown.scale.set(1.06, 0.92, 1.0);
    crown.castShadow = true;
    hair.add(crown);
    const frontPuff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), hairMat);
    frontPuff.position.set(0, 0.34, 0.14);
    frontPuff.castShadow = true;
    hair.add(frontPuff);
  } else if (style === 'flattop') {
    const top = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.28, 0.64, 2, 0.04), hairMat);
    top.position.set(0, 0.38, -0.01);
    top.castShadow = true;
    hair.add(top);
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.34, 0.18, 2, 0.03), hairMat);
    back.position.set(0, 0.16, -0.28);
    hair.add(back);
  } else if (style === 'braids') {
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.18, 0.66, 2, 0.06), hairMat);
    cap.position.set(0, 0.31, -0.02);
    cap.castShadow = true;
    hair.add(cap);
    const strandGeo = new THREE.CylinderGeometry(0.045, 0.04, 0.56, 7);
    const beadGeo = new THREE.SphereGeometry(0.048, 8, 6);
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 4; i++) {
        const strand = new THREE.Mesh(strandGeo, hairMat);
        strand.position.set(side * 0.35, 0.02, 0.16 - i * 0.12);
        strand.rotation.z = side * 0.12;
        strand.castShadow = true;
        hair.add(strand);
        if (i % 2 === 0) {
          const bead = new THREE.Mesh(beadGeo, beadMat);
          bead.position.set(side * 0.38, -0.22, 0.16 - i * 0.12);
          hair.add(bead);
        }
      }
    }
    for (let i = -2; i <= 2; i++) {
      const backStrand = new THREE.Mesh(strandGeo, hairMat);
      backStrand.position.set(i * 0.12, 0.02, -0.34);
      backStrand.rotation.x = 0.08;
      hair.add(backStrand);
    }
  } else if (style === 'dreads') {
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.16, 0.64, 2, 0.05), hairMat);
    cap.position.set(0, 0.3, -0.02);
    cap.castShadow = true;
    hair.add(cap);
    const locGeo = new THREE.CapsuleGeometry(0.048, 0.44, 5, 8);
    const positions = [
      [-0.33, 0.02, 0.12], [-0.34, 0.0, -0.06], [-0.32, 0.02, -0.22],
      [0.33, 0.02, 0.12], [0.34, 0.0, -0.06], [0.32, 0.02, -0.22],
      [-0.18, 0.0, -0.33], [0, -0.02, -0.34], [0.18, 0.0, -0.33],
      [-0.18, 0.39, 0.1], [0, 0.41, 0.06], [0.18, 0.39, 0.1],
    ];
    for (const [lx, ly, lz] of positions) {
      const loc = new THREE.Mesh(locGeo, hairMat);
      loc.position.set(lx, ly, lz);
      loc.castShadow = true;
      hair.add(loc);
    }
  } else if (style === 'twists') {
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.16, 0.64, 2, 0.05), hairMat);
    cap.position.set(0, 0.3, -0.02);
    hair.add(cap);
    const puffGeo = new THREE.SphereGeometry(0.11, 10, 8);
    for (let i = -2; i <= 2; i++) {
      for (let j = -1; j <= 1; j++) {
        const p = new THREE.Mesh(puffGeo, hairMat);
        p.position.set(i * 0.12, 0.38 + (j === 0 ? 0.04 : 0), j * 0.16);
        p.castShadow = true;
        hair.add(p);
      }
    }
    const sideTwist = new THREE.CylinderGeometry(0.042, 0.036, 0.42, 7);
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(sideTwist, hairMat);
        t.position.set(side * 0.34, 0.08, 0.06 - i * 0.14);
        hair.add(t);
      }
    }
  } else {
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.65, 0.18, 0.62, 2, 0.06), hairMat);
    base.position.set(0, 0.32, -0.02);
    base.castShadow = true;
    hair.add(base);
    const bumpGeo = new THREE.SphereGeometry(0.1, 10, 8);
    const bumps = [
      [-0.2, 0.41, 0.14], [-0.05, 0.44, 0.18], [0.1, 0.42, 0.16], [0.22, 0.39, 0.1],
      [-0.18, 0.42, -0.02], [0.0, 0.45, 0.0], [0.18, 0.42, -0.04],
      [-0.15, 0.4, -0.18], [0.05, 0.42, -0.18], [0.19, 0.38, -0.16],
    ];
    for (const [bx, by, bz] of bumps) {
      const b = new THREE.Mesh(bumpGeo, hairMat);
      b.position.set(bx, by, bz);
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
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.22,
    clearcoatRoughness: 0.48,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: config.hairColor,
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.55,
  });
  const beadMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.22, metalness: 0.72 });

  const shirtTex = createShirtTexture(
    config.shirtPattern,
    config.shirtColor,
    config.shirtAccentColor,
    maxAnisotropy,
    config.customShirtDataUrl
  );
  const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.82, metalness: 0.02 });
  const bottomStyle = config.bottomStyle ?? 'pants';
  const sleeveMat =
    config.shirtPattern === 'vest'
      ? new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.78 })
      : config.shirtPattern === 'chef'
      ? new THREE.MeshStandardMaterial({ color: '#faf8f5', roughness: 0.78 })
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
      ? new THREE.MeshStandardMaterial({ color: config.shirtColor, roughness: 0.72, metalness: 0.04 })
      : shirtMat;
  const pantsMat = new THREE.MeshStandardMaterial({ color: config.pantsColor, roughness: 0.84, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: config.shoeColor, roughness: 0.45, metalness: 0.05 });

  // Ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.3),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.62 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Selection ring
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.82, 32),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.04;
  selectionRing.visible = false;
  root.add(selectionRing);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.92, 0);
    if (bottomStyle === 'shorts') {
      // Culotte / short upper segment + bare legs below knee
      const shortPart = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.32, 0.42, 2, 0.04), pantsMat);
      shortPart.position.y = -0.16;
      shortPart.castShadow = true;
      legPivot.add(shortPart);
      const calf = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.42, 0.34, 2, 0.04), skinMat);
      calf.position.y = -0.51;
      calf.castShadow = true;
      legPivot.add(calf);
    } else if (bottomStyle === 'skirt' || bottomStyle === 'dress' || bottomStyle === 'wedding_dress') {
      // Legs hidden cleanly under dress/skirt (bare lower legs for skirt, discreet under long gowns)
      const legMat = bottomStyle === 'skirt' ? skinMat : pantsMat;
      const legMesh = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.72, 0.32, 2, 0.04), legMat);
      legMesh.position.y = -0.36;
      legMesh.castShadow = bottomStyle === 'skirt';
      legPivot.add(legMesh);
    } else {
      const pant = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.72, 0.4, 2, 0.04), pantsMat);
      pant.position.y = -0.36;
      pant.castShadow = true;
      pant.receiveShadow = true;
      legPivot.add(pant);
      if (bottomStyle === 'suit_pants') {
        const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.07, 0.43), pantsMat);
        cuff.position.y = -0.68;
        legPivot.add(cuff);
      }
    }
    // Detailed Roblox/TikTok sneaker (colored upper, crisp white midsole, toe cap, laces & outsole tread)
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.41, 0.15, 0.5, 2, 0.04), shoeMat);
    shoe.position.set(0, -0.775, 0.045);
    shoe.castShadow = true;
    legPivot.add(shoe);
    const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42, metalness: 0.02 });
    const midsole = new THREE.Mesh(new RoundedBoxGeometry(0.425, 0.075, 0.52, 1, 0.02), whiteTrimMat);
    midsole.position.set(0, -0.865, 0.045);
    legPivot.add(midsole);
    const outsole = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.026, 0.51),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.78 })
    );
    outsole.position.set(0, -0.908, 0.045);
    legPivot.add(outsole);
    // White toe cap
    const toeCap = new THREE.Mesh(new RoundedBoxGeometry(0.39, 0.095, 0.16, 2, 0.03), whiteTrimMat);
    toeCap.position.set(0, -0.815, 0.24);
    legPivot.add(toeCap);
    // Crisp white laces bar on top of sneaker
    const laces = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.17), whiteTrimMat);
    laces.position.set(0, -0.695, 0.12);
    legPivot.add(laces);
    // Side sneaker stripes
    for (const sx of [-0.205, 0.205]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.045, 0.24), whiteTrimMat);
      stripe.position.set(sx, -0.775, 0.02);
      legPivot.add(stripe);
    }
    return legPivot;
  };

  const leftLegPivot = makeLeg(-0.22);
  const rightLegPivot = makeLeg(0.22);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // 3D sculpted skirts & dresses attached to hips
  if (bottomStyle === 'skirt') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 0.52, 16), pantsMat);
    skirt.position.set(0, 0.72, 0);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyPivot.add(skirt);
  } else if (bottomStyle === 'dress') {
    const dressColor = config.shirtPattern === 'dress' ? config.shirtColor : config.pantsColor;
    const dressMat = new THREE.MeshStandardMaterial({ color: dressColor, roughness: 0.74 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 0.92, 20), dressMat);
    skirt.position.set(0, 0.52, 0);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyPivot.add(skirt);
    const hemTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.77, 0.025, 8, 24),
      new THREE.MeshStandardMaterial({ color: config.shirtAccentColor || '#fbbf24', roughness: 0.4 })
    );
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = 0.08;
    bodyPivot.add(hemTrim);
  } else if (bottomStyle === 'wedding_dress') {
    // Voluminous layered bridal gown with tulle overlay, satin sash, pearls & train
    const gownColor = config.shirtPattern === 'wedding_dress' ? config.shirtColor : config.pantsColor;
    const gownMat = new THREE.MeshStandardMaterial({ color: gownColor || '#fffdf7', roughness: 0.72 });
    const tulleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.88,
      transparent: true,
      opacity: 0.62,
    });
    const sashMat = new THREE.MeshStandardMaterial({ color: config.shirtAccentColor || '#e2e8f0', roughness: 0.38 });
    const innerBell = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.92, 0.96, 24), gownMat);
    innerBell.position.set(0, 0.5, 0);
    innerBell.castShadow = true;
    innerBell.receiveShadow = true;
    bodyPivot.add(innerBell);
    const outerTulle = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 1.06, 0.88, 24), tulleMat);
    outerTulle.position.set(0, 0.46, 0);
    bodyPivot.add(outerTulle);
    const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.045, 8, 22), sashMat);
    waistBand.rotation.x = Math.PI / 2;
    waistBand.position.set(0, 0.94, 0);
    bodyPivot.add(waistBand);
    // Bridal bow in back
    for (const bx of [-0.14, 0.14]) {
      const bowLoop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), sashMat);
      bowLoop.scale.set(1.2, 0.7, 0.5);
      bowLoop.position.set(bx, 0.92, -0.34);
      bodyPivot.add(bowLoop);
    }
    // Delicate trailing train behind
    const train = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.08, 0.75, 2, 0.03), gownMat);
    train.position.set(0, 0.05, -0.78);
    train.receiveShadow = true;
    bodyPivot.add(train);
  }

  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.94, 0.48, 2, 0.05), shirtMat);
  torso.position.set(0, 1.39, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // 3D sculpted outfit overlays (coat hem, royal ermine collar, mayor tricolor sash)
  if (config.shirtPattern === 'coat') {
    const coatHem = new THREE.Mesh(
      new RoundedBoxGeometry(0.9, 0.34, 0.52, 1, 0.04),
      new THREE.MeshStandardMaterial({ color: config.shirtColor, roughness: 0.76 })
    );
    coatHem.position.set(0, 0.84, 0);
    coatHem.castShadow = true;
    bodyPivot.add(coatHem);
  } else if (config.shirtPattern === 'royal') {
    // 3D white ermine fur collar with dark spots (matching palace reference)
    const ermineMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 });
    const collarBar = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.18, 0.62, 2, 0.06), ermineMat);
    collarBar.position.set(0, 1.84, 0);
    collarBar.castShadow = true;
    bodyPivot.add(collarBar);
    const spotMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
    for (const sx of [-0.36, -0.18, 0, 0.18, 0.36]) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), spotMat);
      spot.position.set(sx, 1.84, 0.31);
      bodyPivot.add(spot);
    }
    // Flowing crimson royal cape with gold hem trim
    const capeMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.72, side: THREE.DoubleSide });
    const cape = new THREE.Mesh(new RoundedBoxGeometry(0.98, 1.38, 0.08, 1, 0.03), capeMat);
    cape.position.set(0, 1.18, -0.32);
    cape.rotation.x = 0.08;
    cape.castShadow = true;
    bodyPivot.add(cape);
    const goldHem = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.09, 0.1),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.22 })
    );
    goldHem.position.set(0, 0.52, -0.37);
    bodyPivot.add(goldHem);
  } else if (config.shirtPattern === 'mayor') {
    // Diagonal 3D tricolor sash + gold tassel + chunky silver Cuban chain (matching TikTok mayor look!)
    const sashGroup = new THREE.Group();
    sashGroup.position.set(0, 1.39, 0.25);
    sashGroup.rotation.z = 0.76;
    const blueStripe = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.04), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.5 }));
    blueStripe.position.y = 0.055;
    const whiteStripe = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.04), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }));
    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.04), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 }));
    redStripe.position.y = -0.055;
    sashGroup.add(blueStripe, whiteStripe, redStripe);
    bodyPivot.add(sashGroup);
    const tassel = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.25 })
    );
    tassel.position.set(0.32, 0.98, 0.27);
    bodyPivot.add(tassel);
    // Gleaming metallic silver Cuban link chain
    const chromeMat = new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', metalness: 0.95, roughness: 0.14, clearcoat: 0.5 });
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 18, Math.PI), chromeMat);
    chain.position.set(0, 1.73, 0.25);
    chain.rotation.z = Math.PI;
    bodyPivot.add(chain);
    const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), chromeMat);
    pendant.position.set(0, 1.46, 0.26);
    bodyPivot.add(pendant);
  }

  // Backpack accessory on torso
  if (config.prop === 'bag') {
    const bagMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.72 });
    const pack = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.72, 0.28, 2, 0.06), bagMat);
    pack.position.set(0, 1.4, -0.36);
    pack.castShadow = true;
    bodyPivot.add(pack);
    const pocket = new THREE.Mesh(
      new RoundedBoxGeometry(0.46, 0.3, 0.1, 1, 0.03),
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.65 })
    );
    pocket.position.set(0, 1.24, -0.52);
    bodyPivot.add(pocket);
  }

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 16), skinMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.86, 0);
  bodyPivot.add(collar);

  if (bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress') {
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.08, 0.5),
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4, metalness: 0.2 })
    );
    belt.position.set(0, 0.95, 0);
    bodyPivot.add(belt);
    if (bottomStyle === 'suit_pants' || config.shirtPattern === 'suit' || config.shirtPattern === 'tuxedo') {
      const buckle = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.09, 0.04),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.9, roughness: 0.2 })
      );
      buckle.position.set(0, 0.95, 0.26);
      bodyPivot.add(buckle);
    }
  }

  const makeArm = (xOffset: number, withProp: boolean) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 1.76, 0);
    const sleeve = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.66, 0.38, 2, 0.05), sleeveMat);
    sleeve.position.y = -0.26;
    sleeve.castShadow = true;
    armPivot.add(sleeve);
    if (config.shirtPattern === 'suit' || config.shirtPattern === 'tuxedo' || config.shirtPattern === 'blazer') {
      const cuff = new THREE.Mesh(
        new THREE.BoxGeometry(0.37, 0.07, 0.39),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.72 })
      );
      cuff.position.y = -0.57;
      armPivot.add(cuff);
    }
    const hand = new THREE.Mesh(new RoundedBoxGeometry(0.31, 0.24, 0.31, 3, 0.08), skinMat);
    hand.position.y = -0.68;
    hand.castShadow = true;
    armPivot.add(hand);
    if (withProp) {
      const pMesh = buildHandProp(config.prop);
      if (pMesh) armPivot.add(pMesh);
    }
    return armPivot;
  };

  const leftArmPivot = makeArm(-0.62, false);
  const rightArmPivot = makeArm(0.62, true);
  bodyPivot.add(leftArmPivot, rightArmPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.88, 0);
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
    alphaTest: 0.04,
    roughness: 0.4,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mouthMaterial = new THREE.MeshStandardMaterial({
    map: getMouthTexture('rest'),
    transparent: true,
    alphaTest: 0.04,
    roughness: 0.4,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Iconic beveled cylindrical Roblox-style head using LatheGeometry
  const headProfile = [
    new THREE.Vector2(0.0, -0.31),
    new THREE.Vector2(0.21, -0.31),
    new THREE.Vector2(0.295, -0.27),
    new THREE.Vector2(0.335, -0.18),
    new THREE.Vector2(0.338, 0.0),
    new THREE.Vector2(0.335, 0.18),
    new THREE.Vector2(0.295, 0.27),
    new THREE.Vector2(0.21, 0.31),
    new THREE.Vector2(0.0, 0.31),
  ];
  const headGeo = new THREE.LatheGeometry(headProfile, 24);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.34;
  head.castShadow = true;
  head.receiveShadow = true;
  headPivot.add(head);

  // Curved facial decal mapped seamlessly onto the front of the cylinder head
  const faceDecal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.343, 0.343, 0.5, 20, 1, true, -0.78, 1.56),
    faceMaterial
  );
  faceDecal.position.y = 0.33;
  headPivot.add(faceDecal);

  // Dedicated curved mouth viseme overlay for fluid lip-sync without changing eyes/brows
  const mouthDecal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3455, 0.3455, 0.5, 20, 1, true, -0.78, 1.56),
    mouthMaterial
  );
  mouthDecal.position.y = 0.33;
  mouthDecal.visible = false;
  headPivot.add(mouthDecal);

  // Hair & optional hat / glasses
  const hairGroup = buildHairMesh(config.hairStyle, hairMat, beadMat);
  hairGroup.position.y = 0.34;
  headPivot.add(hairGroup);

  const hatGroup = buildHatMesh(config.hat, config.shirtAccentColor || config.shirtColor);
  if (hatGroup) {
    hatGroup.position.y = 0.34;
    headPivot.add(hatGroup);
  }

  const glassesGroup = buildGlassesMesh(config.glasses);
  if (glassesGroup) {
    headPivot.add(glassesGroup);
  }

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 2.75, 0.9),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.y = 1.37;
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
        if (m instanceof THREE.MeshStandardMaterial && m.map && !texSet.has(m.map) && m.map !== sharedContactShadowTex) {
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

function createPalmTree(trunkMat: THREE.Material, leafMat: THREE.Material, height: number): THREE.Group {
  const tree = new THREE.Group();
  const segments = 5;
  let curY = 0;
  let curX = 0;
  for (let i = 0; i < segments; i++) {
    const h = height / segments;
    const rBot = 0.24 - i * 0.025;
    const rTop = 0.21 - i * 0.025;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h + 0.08, 7), trunkMat);
    seg.position.set(curX, curY + h / 2, 0);
    seg.rotation.z = -0.05 * (i % 2 === 0 ? 1 : 0.4);
    seg.castShadow = true;
    tree.add(seg);
    curY += h;
    curX += 0.08;
  }

  const crown = new THREE.Group();
  crown.position.set(curX, curY, 0);
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = (i / fronds) * Math.PI * 2;
    const leaf = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.1, 2.2, 1, 0.04), leafMat);
    leaf.position.set(0, 0.12, 1.05);
    leaf.rotation.x = 0.28;
    leaf.castShadow = true;
    frondPivot.add(leaf);
    crown.add(frondPivot);
  }
  tree.add(crown);
  tree.userData.crown = crown;
  return tree;
}

function createPurpleTree(trunkMat: THREE.Material, canopyMat: THREE.Material, scale = 1): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.3, 8), trunkMat);
  trunk.position.y = 1.15;
  trunk.castShadow = true;
  tree.add(trunk);

  const mainSphere = new THREE.Mesh(new THREE.SphereGeometry(1.45, 16, 14), canopyMat);
  mainSphere.position.set(0, 3.05, 0);
  mainSphere.scale.set(1.0, 1.08, 1.0);
  mainSphere.castShadow = true;
  tree.add(mainSphere);

  const sideSphere = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), canopyMat);
  sideSphere.position.set(0.7, 2.75, 0.35);
  sideSphere.castShadow = true;
  tree.add(sideSphere);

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

  const woodMat = track(new THREE.MeshStandardMaterial({ color: '#6b4730', roughness: 0.9 }));
  const metalMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.72 }));
  const leafMat = track(new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 }));
  const purpleCanopyMat = track(new THREE.MeshStandardMaterial({ color: preset === 'marche' ? '#ec4899' : '#a855f7', roughness: 0.68 }));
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

      const purple = createPurpleTree(woodMat, purpleCanopyMat, 0.85 + (Math.abs(z) % 3) * 0.12);
      purple.position.set(side * 8.6, 0.16, z + 3.2);
      root.add(purple);

      const palm = createPalmTree(woodMat, leafMat, 6.2 + (Math.abs(z) % 2) * 1.1);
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
