/**
 * Moonbloc 3D Engine — Object Modeling Engine
 * Universal procedural multi-part PBR builders across all 9 categories:
 * buildings, vehicles, furniture, electronics, tools, everyday, animals,
 * creatures, and nature. Every model pivots flush at bottom-center (y = 0).
 */

import * as THREE from 'three';
import { createBeveledExtrusion, createLoftGeometry, createSculptedLathe, createVariableTube } from './GeometryEngine';
import { MaterialEngine } from './MaterialEngine';
import {
  DEFAULT_QUALITY_CONFIG,
  computeAdaptiveSegments,
  computeObjectComplexity,
  type QualityConfig,
} from './QualityProfile';
import type { ObjectCategory, ObjectSpec } from './types';

export const OBJECT_CATEGORY_LABELS: Record<ObjectCategory, string> = {
  buildings: 'Bâtiments',
  vehicles: 'Véhicules',
  furniture: 'Meubles',
  electronics: 'Électronique',
  tools: 'Outils',
  everyday: 'Objets quotidiens',
  animals: 'Animaux',
  creatures: 'Créatures',
  nature: 'Nature',
};

export const DEFAULT_OBJECT_VARIANTS: Record<ObjectCategory, string[]> = {
  buildings: ['Maison moderne', 'Pavillon'],
  vehicles: ['Berline compacte', 'Utilitaire'],
  furniture: ['Fauteuil studio', 'Bureau chêne'],
  electronics: ['Caméra cinéma', 'Moniteur studio'],
  tools: ['Marteau', 'Clé plate'],
  everyday: ['Tasse céramique', 'Lampe de bureau'],
  animals: ['Renard stylisé', 'Oiseau'],
  creatures: ['Golem cristal', 'Esprit forêt'],
  nature: ['Arbre feuillu', 'Rochers stratifiés'],
};

function addShadow(mesh: THREE.Mesh, group: THREE.Group, name: string): THREE.Mesh {
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function buildObjectModel(
  spec: ObjectSpec,
  matEngine: MaterialEngine,
  quality: QualityConfig = DEFAULT_QUALITY_CONFIG
): THREE.Group {
  const group = new THREE.Group();
  group.name = `Object_${spec.category}_${spec.variant.replace(/\s+/g, '_')}`;

  const complexity = computeObjectComplexity(spec.category, spec.detailLevel ?? 1);
  const seg = (base: number, minSegs = 4) =>
    computeAdaptiveSegments(base, 'object', quality, minSegs, complexity);
  const secSeg = (base: number, minSegs = 4) =>
    computeAdaptiveSegments(base, 'secondary', quality, minSegs, complexity);
  const texSize = quality.textureSize;

  const primary = matEngine.createMaterial(spec.material, spec.primaryColor, { textureSize: texSize });
  const secondary = matEngine.createMaterial(
    spec.material === 'metal' ? 'plastic' : 'metal',
    spec.secondaryColor,
    { textureSize: texSize }
  );
  const glass = matEngine.createMaterial('glass', '#cbe5ff', { textureSize: texSize });
  const wood = matEngine.createMaterial('wood', '#8a6240', { textureSize: texSize });
  const stone = matEngine.createMaterial('stone', '#8f939a', { textureSize: texSize });
  const leaf = matEngine.createMaterial('nature', '#3d6e47', { textureSize: texSize });

  switch (spec.category) {
    case 'buildings': {
      // Multi-part modern house: stone plinth, stucco volume, cantilevered roof, framed glass windows, door
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 2.2), stone), group, 'Foundation').position.y = 0.12;
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.55, 1.9), primary), group, 'MainWalls').position.y = 1.015;
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 2.35), secondary), group, 'RoofSlab').position.y = 1.88;
      // Upper terrace volume
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.4), primary), group, 'UpperLevel').position.set(-0.35, 2.44, -0.1);
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 1.65), secondary), group, 'UpperRoof').position.set(-0.35, 2.98, -0.1);
      // Recessed front window & door
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.72, 0.05), glass);
      win.position.set(0.45, 1.08, 0.95);
      group.add(win);
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.8, 0.03), secondary), group, 'WindowFrame').position.set(0.45, 1.08, 0.93);
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.08, 0.08), wood), group, 'FrontDoor').position.set(-0.68, 0.78, 0.95);
      addShadow(new THREE.Mesh(new THREE.SphereGeometry(0.035, secSeg(10, 6), secSeg(10, 6)), secondary), group, 'DoorHandle').position.set(-0.5, 0.76, 1.01);
      // Balcony glass rail
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.36, 0.03), glass);
      rail.position.set(0.75, 2.15, 0.85);
      group.add(rail);
      break;
    }

    case 'vehicles': {
      // Sculpted compact sedan silhouette using beveled extrusion + wheels + headlights + cabin glass
      const bodyShape = new THREE.Shape();
      bodyShape.moveTo(-1.15, 0.24);
      bodyShape.lineTo(1.12, 0.24);
      bodyShape.quadraticCurveTo(1.24, 0.35, 1.18, 0.56);
      bodyShape.lineTo(0.68, 0.68);
      bodyShape.quadraticCurveTo(0.42, 1.06, 0.05, 1.08);
      bodyShape.lineTo(-0.58, 1.04);
      bodyShape.quadraticCurveTo(-0.92, 0.94, -1.04, 0.62);
      bodyShape.lineTo(-1.22, 0.48);
      bodyShape.quadraticCurveTo(-1.25, 0.3, -1.15, 0.24);

      const chassisGeo = createBeveledExtrusion(bodyShape, 0.96, 0.06, 0.06, seg(4, 2));
      chassisGeo.translate(0, 0, -0.48);
      addShadow(new THREE.Mesh(chassisGeo, primary), group, 'CarChassis');

      // Cabin window band
      const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 1.02), glass);
      cabinGlass.position.set(-0.18, 0.82, 0);
      group.add(cabinGlass);

      // 4 wheels with rim hubs
      const tireMat = matEngine.createMaterial('plastic', '#1c1f24', { roughness: 0.88, textureSize: texSize });
      const tireSeg = seg(20, 10);
      const rimSeg = secSeg(12, 8);
      for (const [wx, wz] of [[-0.72, 0.54], [0.72, 0.54], [-0.72, -0.54], [0.72, -0.54]]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, tireSeg), tireMat);
        tire.rotation.x = Math.PI / 2;
        tire.position.set(wx, 0.24, wz);
        addShadow(tire, group, 'Tire');
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.175, rimSeg), secondary);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(wx, 0.24, wz);
        group.add(rim);
      }

      // Headlights & taillights
      const headMat = new THREE.MeshStandardMaterial({ color: '#fff8db', emissive: '#fde68a', emissiveIntensity: 0.6 });
      const tailMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#b91c1c', emissiveIntensity: 0.5 });
      for (const sz of [-0.32, 0.32]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.2), headMat);
        hl.position.set(1.2, 0.48, sz);
        group.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.22), tailMat);
        tl.position.set(-1.22, 0.5, sz);
        group.add(tl);
      }
      break;
    }

    case 'furniture': {
      // Modern lounge studio armchair: angled wooden legs + sculpted seat + wrapped backrest + cushion
      const legSeg = secSeg(12, 6);
      for (const [lx, lz, rx, rz] of [
        [-0.36, -0.34, 0.08, -0.08],
        [0.36, -0.34, 0.08, 0.08],
        [-0.36, 0.34, -0.08, -0.08],
        [0.36, 0.34, -0.08, 0.08],
      ]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.42, legSeg), wood);
        leg.position.set(lx, 0.21, lz);
        leg.rotation.set(rx, 0, rz);
        addShadow(leg, group, 'ChairLeg');
      }
      const seat = createLoftGeometry([
        { center: new THREE.Vector3(0, 0.38, 0), rx: 0.42, rz: 0.38, squareness: 2.8 },
        { center: new THREE.Vector3(0, 0.52, 0), rx: 0.44, rz: 0.4, squareness: 2.8 },
      ], { radialSegments: seg(24, 12), capStart: true, capEnd: true });
      addShadow(new THREE.Mesh(seat, primary), group, 'ChairSeat');

      const backCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.42, 0.72, 0.22),
        new THREE.Vector3(-0.4, 0.84, -0.18),
        new THREE.Vector3(0, 0.9, -0.38),
        new THREE.Vector3(0.4, 0.84, -0.18),
        new THREE.Vector3(0.42, 0.72, 0.22),
      ]);
      const backGeo = createVariableTube(backCurve, seg(26, 12), seg(12, 8), (t) => 0.085 + Math.sin(t * Math.PI) * 0.045, true);
      addShadow(new THREE.Mesh(backGeo, primary), group, 'ChairBack');
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.1), secondary);
      cushion.position.set(0, 0.66, -0.18);
      cushion.rotation.x = -0.22;
      addShadow(cushion, group, 'ChairCushion');
      break;
    }

    case 'electronics': {
      // Cinema camera rig on tripod base plate: body, telephoto lens, matte box, viewfinder, handle
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.38), secondary), group, 'BasePlate').position.y = 0.025;
      addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.34), primary), group, 'CameraBody').position.set(0, 0.18, -0.02);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.32, seg(24, 12)), secondary);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.18, 0.26);
      addShadow(barrel, group, 'LensBarrel');
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.08), matEngine.createMaterial('plastic', '#111317', { textureSize: texSize }));
      hood.position.set(0, 0.18, 0.44);
      addShadow(hood, group, 'MatteBox');
      const optic = new THREE.Mesh(new THREE.CircleGeometry(0.072, seg(24, 12)), glass);
      optic.position.set(0, 0.18, 0.425);
      group.add(optic);
      // Top handle
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.29, -0.14),
        new THREE.Vector3(0, 0.38, -0.1),
        new THREE.Vector3(0, 0.38, 0.12),
        new THREE.Vector3(0, 0.29, 0.14),
      ]);
      addShadow(new THREE.Mesh(createVariableTube(handleCurve, seg(16, 8), secSeg(8, 6), () => 0.018, true), secondary), group, 'TopHandle');
      break;
    }

    case 'tools': {
      // Sculpted carpenter claw hammer lying angled on a wooden display stand
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.04, 0),
        new THREE.Vector3(0, 0.32, 0),
        new THREE.Vector3(0, 0.62, 0),
      ]);
      const hGeo = createVariableTube(handleCurve, seg(16, 8), seg(12, 8), (t) => 0.028 + Math.sin(t * Math.PI) * 0.008, true);
      addShadow(new THREE.Mesh(hGeo, wood), group, 'HammerHandle');
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.07), secondary);
      head.position.set(0.02, 0.6, 0);
      addShadow(head, group, 'HammerHead');
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.06, seg(16, 8)), primary);
      face.rotation.z = Math.PI / 2;
      face.position.set(0.14, 0.6, 0);
      addShadow(face, group, 'StrikeFace');
      const claw = createBeveledExtrusion(
        (() => {
          const s = new THREE.Shape();
          s.moveTo(0, 0.03);
          s.quadraticCurveTo(-0.1, 0.02, -0.15, -0.05);
          s.lineTo(-0.11, -0.05);
          s.quadraticCurveTo(-0.07, -0.01, 0, -0.025);
          s.closePath();
          return s;
        })(),
        0.045, 0.006, 0.006, seg(2, 1)
      );
      claw.translate(-0.08, 0.6, -0.0225);
      addShadow(new THREE.Mesh(claw, primary), group, 'HammerClaw');
      break;
    }

    case 'everyday': {
      // Sculpted ceramic mug with curved handle + saucer
      const latheSeg = seg(28, 14);
      const saucer = createSculptedLathe([
        [0.001, 0], [0.22, 0], [0.28, 0.025], [0.3, 0.04], [0.26, 0.042], [0.18, 0.018], [0.001, 0.018],
      ], latheSeg);
      addShadow(new THREE.Mesh(saucer, secondary), group, 'Saucer');
      const mug = createSculptedLathe([
        [0.001, 0.02], [0.13, 0.02], [0.155, 0.08], [0.16, 0.28], [0.145, 0.285], [0.14, 0.08], [0.115, 0.035], [0.001, 0.035],
      ], latheSeg);
      addShadow(new THREE.Mesh(mug, primary), group, 'MugBody');
      const handle = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.145, 0.23, 0),
        new THREE.Vector3(0.245, 0.215, 0),
        new THREE.Vector3(0.24, 0.1, 0),
        new THREE.Vector3(0.145, 0.08, 0),
      ]);
      addShadow(new THREE.Mesh(createVariableTube(handle, seg(16, 8), seg(10, 6), () => 0.019, true), primary), group, 'MugHandle');
      break;
    }

    case 'animals': {
      // Sculpted stylized fox: arched spine body, chest puff, head + muzzle + ears, 4 tapered legs, bushy tail
      const bodyCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.34, -0.36),
        new THREE.Vector3(0, 0.38, -0.05),
        new THREE.Vector3(0, 0.4, 0.26),
      ]);
      addShadow(new THREE.Mesh(createVariableTube(bodyCurve, seg(18, 10), seg(14, 8), (t) => 0.14 + Math.sin(t * Math.PI) * 0.04, true), primary), group, 'FoxBody');
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, seg(18, 10), seg(14, 8)), primary);
      head.position.set(0, 0.52, 0.38);
      head.scale.set(1.0, 0.9, 1.15);
      addShadow(head, group, 'FoxHead');
      const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, seg(14, 8)), secondary);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0.48, 0.55);
      addShadow(muzzle, group, 'FoxMuzzle');
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, secSeg(10, 6)), primary);
        ear.position.set(s * 0.09, 0.66, 0.34);
        ear.rotation.z = s * -0.18;
        addShadow(ear, group, 'FoxEar');
      }
      for (const [lx, lz] of [[-0.09, 0.22], [0.09, 0.22], [-0.09, -0.26], [0.09, -0.26]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.024, 0.32, secSeg(10, 6)), primary);
        leg.position.set(lx, 0.16, lz);
        addShadow(leg, group, 'FoxLeg');
      }
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.34, -0.36),
        new THREE.Vector3(0, 0.42, -0.62),
        new THREE.Vector3(0, 0.32, -0.84),
      ]);
      addShadow(new THREE.Mesh(createVariableTube(tailCurve, seg(14, 8), seg(12, 8), (t) => 0.05 + Math.sin(t * Math.PI) * 0.075, true), primary), group, 'FoxTail');
      break;
    }

    case 'creatures': {
      // Sculpted stone-and-crystal guardian golem
      addShadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), stone), group, 'GolemTorso').position.y = 0.92;
      addShadow(new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glass), group, 'GolemCore').position.set(0, 0.96, 0.26);
      const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), stone);
      head.position.set(0, 1.32, 0.06);
      addShadow(head, group, 'GolemHead');
      for (const s of [-1, 1]) {
        const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), primary);
        pauldron.position.set(s * 0.42, 1.08, 0);
        addShadow(pauldron, group, 'Pauldron');
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.6, secSeg(8, 6)), stone);
        arm.position.set(s * 0.46, 0.72, 0.08);
        arm.rotation.z = s * 0.14;
        addShadow(arm, group, 'GolemArm');
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.22), stone);
        leg.position.set(s * 0.17, 0.31, 0);
        addShadow(leg, group, 'GolemLeg');
      }
      break;
    }

    case 'nature': {
      // Organic curved tree trunk with root flare + layered botanical canopy clusters
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.05, 0.45, -0.02),
        new THREE.Vector3(-0.04, 0.95, 0.04),
        new THREE.Vector3(0.02, 1.4, 0.0),
      ]);
      addShadow(
        new THREE.Mesh(
          createVariableTube(trunkCurve, seg(18, 10), seg(12, 8), (t) => 0.16 * (1 - t * 0.55) + (t < 0.18 ? (0.18 - t) * 0.35 : 0), true),
          wood
        ),
        group,
        'TreeTrunk'
      );
      const foliageDetail = quality.profile === 'mobile' ? 1 : quality.profile === 'max' ? 3 : 2;
      const canopyPositions: Array<[number, number, number, number]> = [
        [0, 1.62, 0, 0.56],
        [0.38, 1.42, 0.18, 0.38],
        [-0.36, 1.46, -0.14, 0.4],
        [0.12, 1.48, -0.34, 0.36],
        [-0.14, 1.88, 0.12, 0.35],
      ];
      for (const [cx, cy, cz, cr] of canopyPositions) {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, foliageDetail), leaf);
        crown.scale.set(1.08, 0.85, 1.04);
        crown.position.set(cx, cy, cz);
        addShadow(crown, group, 'FoliageCluster');
      }
      break;
    }
  }

  group.scale.setScalar(spec.scale);
  return group;
}
