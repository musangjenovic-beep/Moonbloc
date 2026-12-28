import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ScenePresetId } from '../types/studio';
import { buildRealisticShadeTree, type EnvironmentRig } from './models';
import {
  createAshlarStoneTexture,
  createAwningTexture,
  createBarberPoleTexture,
  createBarkBumpTexture,
  createBarkTexture,
  createBrickTexture,
  createCrosswalkTexture,
  createGrassTexture,
  createLeafCanopyTexture,
  createMarbleTexture,
  createMenuBoardTexture,
  createRoadTexture,
  createSidewalkTexture,
  createSignTexture,
  createTileFloorTexture,
  createWoodFloorTexture,
} from './textures';

export type ExtraScenePresetId = Extract<
  ScenePresetId,
  'boulangerie' | 'mairie' | 'palais' | 'rue_marchande' | 'fete_nuit' | 'snack'
>;

interface FireworkBurst {
  group: THREE.Group;
  particles: { mesh: THREE.Mesh; dir: THREE.Vector3; speed: number }[];
  material: THREE.MeshBasicMaterial;
  phase: number;
  period: number;
  baseColor: THREE.Color;
  origin: THREE.Vector3;
}

export function createExtraEnvironment(
  preset: ExtraScenePresetId,
  maxAnisotropy: number
): EnvironmentRig {
  const root = new THREE.Group();
  const disposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];
  const palmCrowns: THREE.Object3D[] = [];
  const fountainJets: THREE.Mesh[] = [];
  const lampLights: THREE.MeshStandardMaterial[] = [];
  let updateFn: ((time: number, dt: number) => void) | undefined;

  const track = <T extends THREE.Texture | THREE.Material | THREE.BufferGeometry>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  if (preset === 'boulangerie') {
    // Glossy red/white checkered tile floor matching the TikTok reference
    const floorTex = track(
      createTileFloorTexture('#dc2626', '#fef9f2', '#e5d5c5', 4, 5, 5, maxAnisotropy)
    );
    const floorMat = track(
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.24, metalness: 0.06 })
    );
    const floor = new THREE.Mesh(track(new THREE.BoxGeometry(36, 0.2, 34)), floorMat);
    floor.position.set(0, -0.1, -5);
    floor.receiveShadow = true;
    root.add(floor);

    // Warm cream walls with honey wood wainscoting
    const creamMat = track(new THREE.MeshStandardMaterial({ color: '#fdf3dc', roughness: 0.86 }));
    const woodTex = track(createWoodFloorTexture('#c27d38', '#8a4f1b', 2, 1, maxAnisotropy));
    const woodMat = track(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62 }));
    const darkWoodMat = track(new THREE.MeshStandardMaterial({ color: '#7c3f12', roughness: 0.65 }));
    const trimMat = track(new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.58 }));

    const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(36, 12, 0.6)), creamMat);
    backWall.position.set(0, 6, -11.5);
    backWall.receiveShadow = true;
    root.add(backWall);

    const sideWallL = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 12, 28)), creamMat);
    sideWallL.position.set(-13.5, 6, -1);
    sideWallL.receiveShadow = true;
    root.add(sideWallL);

    const sideWallR = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 12, 28)), creamMat);
    sideWallR.position.set(13.5, 6, -1);
    sideWallR.receiveShadow = true;
    root.add(sideWallR);

    // Wainscoting panels
    const backWainscot = new THREE.Mesh(track(new THREE.BoxGeometry(27, 2.5, 0.18)), woodMat);
    backWainscot.position.set(0, 1.25, -11.12);
    backWainscot.receiveShadow = true;
    root.add(backWainscot);
    const backRail = new THREE.Mesh(track(new THREE.BoxGeometry(27.2, 0.16, 0.28)), trimMat);
    backRail.position.set(0, 2.52, -11.08);
    root.add(backRail);

    // Ceiling & beams
    const ceilMat = track(new THREE.MeshStandardMaterial({ color: '#fff8eb', roughness: 0.92 }));
    const ceiling = new THREE.Mesh(track(new THREE.BoxGeometry(30, 0.4, 28)), ceilMat);
    ceiling.position.set(0, 10.6, -1);
    root.add(ceiling);
    for (const bz of [-8, -2, 4]) {
      const beam = new THREE.Mesh(track(new THREE.BoxGeometry(27.5, 0.45, 0.5)), darkWoodMat);
      beam.position.set(0, 10.2, bz);
      root.add(beam);
    }

    // Large "BOULANGERIE" wooden sign above the shelves
    const signTex = track(createSignTexture('BOULANGERIE', '#78350f', '#fef3c7', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(9.2, 1.75, 0.24)),
      track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.48 }))
    );
    sign.position.set(0, 8.15, -11.05);
    root.add(sign);

    // Subtle striped interior canopy under the sign
    const awningTex = track(createAwningTexture('#b91c1c', '#fff7ed', maxAnisotropy));
    const awning = new THREE.Mesh(
      track(new THREE.BoxGeometry(10.8, 0.18, 1.9)),
      track(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 }))
    );
    awning.position.set(0, 6.95, -10.25);
    awning.rotation.x = 0.28;
    awning.castShadow = true;
    root.add(awning);

    // Back wooden bread shelving unit packed with baguettes, loaves & croissants
    const shelfBack = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, 5.4, 0.2)), darkWoodMat);
    shelfBack.position.set(0, 3.8, -11.02);
    root.add(shelfBack);

    const breadCrustMat = track(new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.78 }));
    const breadGoldMat = track(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.72 }));
    const breadLightMat = track(new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.75 }));
    const baguetteGeo = track(new THREE.CapsuleGeometry(0.11, 0.72, 4, 8));
    const bouleGeo = track(new THREE.SphereGeometry(0.28, 10, 8));
    const loafGeo = track(new RoundedBoxGeometry(0.62, 0.32, 0.36, 1, 0.08));

    const shelfHeights = [2.45, 3.55, 4.65, 5.75];
    shelfHeights.forEach((sy, rowIdx) => {
      const plank = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 0.14, 1.25)), woodMat);
      plank.position.set(0, sy, -10.42);
      plank.castShadow = true;
      plank.receiveShadow = true;
      root.add(plank);

      for (let i = -5; i <= 5; i++) {
        const bx = i * 0.96;
        if (rowIdx === 0 || rowIdx === 2) {
          // Golden loaves
          const loaf = new THREE.Mesh(loafGeo, (i + rowIdx) % 2 === 0 ? breadCrustMat : breadGoldMat);
          loaf.position.set(bx, sy + 0.23, -10.35);
          loaf.castShadow = true;
          root.add(loaf);
        } else if (rowIdx === 1) {
          // Round boules
          const b = new THREE.Mesh(bouleGeo, breadGoldMat);
          b.scale.set(1.1, 0.72, 1.0);
          b.position.set(bx, sy + 0.24, -10.32);
          b.castShadow = true;
          root.add(b);
        } else {
          // Standing diagonal baguettes in baskets
          const bag = new THREE.Mesh(baguetteGeo, breadLightMat);
          bag.position.set(bx, sy + 0.48, -10.4);
          bag.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.16;
          bag.rotation.x = 0.25;
          bag.castShadow = true;
          root.add(bag);
        }
      }
    });

    // Side verticals of shelf rack
    for (const sx of [-5.75, -1.9, 1.9, 5.75]) {
      const upright = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 5.6, 1.32)), darkWoodMat);
      upright.position.set(sx, 3.85, -10.4);
      root.add(upright);
    }

    // Arched brick stone oven on back-left
    const brickTex = track(createBrickTexture('#b45309', '#d6cfc2', 2, 2, maxAnisotropy));
    const ovenMat = track(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 }));
    const ovenBase = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 2.2, 2.8)), ovenMat);
    ovenBase.position.set(-9.4, 1.1, -9.6);
    ovenBase.castShadow = true;
    ovenBase.receiveShadow = true;
    root.add(ovenBase);
    const ovenDome = new THREE.Mesh(track(new THREE.SphereGeometry(2.05, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2)), ovenMat);
    ovenDome.position.set(-9.4, 2.2, -9.6);
    ovenDome.castShadow = true;
    root.add(ovenDome);
    const chimney = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.42, 0.48, 6.2, 10)),
      track(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.45 }))
    );
    chimney.position.set(-9.4, 7.1, -9.6);
    root.add(chimney);
    const fireMat = track(
      new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 1.8, roughness: 0.3 })
    );
    lampLights.push(fireMat);
    const fireMouth = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 1.15, 0.2)), fireMat);
    fireMouth.position.set(-9.4, 2.65, -8.12);
    root.add(fireMouth);

    // Pastry menu board on right wall
    const menuTex = track(
      createMenuBoardTexture(
        'TARIFS DU JOUR',
        ['Baguette tradition ....... 1,20 €', 'Croissant au beurre ...... 1,30 €', 'Pain au chocolat ......... 1,40 €', 'Tarte aux pommes ......... 3,80 €'],
        maxAnisotropy
      )
    );
    const menu = new THREE.Mesh(
      track(new THREE.BoxGeometry(4.6, 2.35, 0.16)),
      track(new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.65 }))
    );
    menu.position.set(9.2, 5.2, -11.08);
    root.add(menu);

    // Glass pastry vitrine counter (placed behind central acting zone at z = -6.2)
    const counterBase = new THREE.Mesh(track(new RoundedBoxGeometry(10.4, 1.35, 1.8, 1, 0.05)), woodMat);
    counterBase.position.set(0, 0.675, -6.2);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    root.add(counterBase);
    const counterTop = new THREE.Mesh(
      track(new THREE.BoxGeometry(10.6, 0.14, 1.98)),
      track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.05 }))
    );
    counterTop.position.set(0, 1.42, -6.2);
    counterTop.receiveShadow = true;
    root.add(counterTop);

    const glassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.12,
        clearcoat: 0.8,
      })
    );
    const vitrine = new THREE.Mesh(track(new THREE.BoxGeometry(6.4, 1.15, 1.4)), glassMat);
    vitrine.position.set(-1.3, 2.06, -6.2);
    root.add(vitrine);

    // Brass frame on vitrine
    const brassMat = track(new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.85, roughness: 0.28 }));
    const vitrineTopRim = new THREE.Mesh(track(new THREE.BoxGeometry(6.48, 0.06, 1.46)), brassMat);
    vitrineTopRim.position.set(-1.3, 2.65, -6.2);
    root.add(vitrineTopRim);

    // Tiered pastry trays inside vitrine
    const trayMat = track(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35, metalness: 0.25 }));
    const pastryColors = ['#f59e0b', '#fb7185', '#fef08a', '#7c2d12', '#fde047'];
    for (let i = 0; i < 3; i++) {
      const tx = -3.3 + i * 2.0;
      const tray = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 0.07, 1.05)), trayMat);
      tray.position.set(tx, 1.56, -6.2);
      root.add(tray);
      for (let p = -1; p <= 1; p++) {
        const cake = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.2, 0.24, 0.24, 10)),
          track(new THREE.MeshStandardMaterial({ color: pastryColors[(i + p + 4) % pastryColors.length], roughness: 0.65 }))
        );
        cake.position.set(tx + p * 0.44, 1.72, -6.2);
        root.add(cake);
      }
    }

    // Vintage cash register on right side of counter
    const regBody = new THREE.Mesh(
      track(new RoundedBoxGeometry(1.1, 0.72, 0.9, 1, 0.05)),
      track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.38, metalness: 0.55 }))
    );
    regBody.position.set(3.8, 1.84, -6.15);
    regBody.castShadow = true;
    root.add(regBody);
    const regScreen = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.75, 0.42, 0.12)),
      track(new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.4 }))
    );
    regScreen.position.set(3.8, 2.38, -6.22);
    root.add(regScreen);

    // Side bread basket barrel near left wall
    const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.62, 1.4, 12)), woodMat);
    barrel.position.set(-7.6, 0.7, -3.5);
    barrel.castShadow = true;
    root.add(barrel);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const bag = new THREE.Mesh(baguetteGeo, breadGoldMat);
      bag.position.set(-7.6 + Math.cos(a) * 0.28, 1.65, -3.5 + Math.sin(a) * 0.28);
      bag.rotation.z = Math.cos(a) * 0.22;
      bag.rotation.x = Math.sin(a) * 0.22;
      root.add(bag);
    }

    // Warm hanging pendant lamps
    const bulbMat = track(
      new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fbbf24', emissiveIntensity: 1.5, roughness: 0.2 })
    );
    lampLights.push(bulbMat);
    const cordMat = track(new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.6 }));
    for (const lx of [-5.2, 0, 5.2]) {
      const cord = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6)), cordMat);
      cord.position.set(lx, 8.8, -5.6);
      root.add(cord);
      const shade = new THREE.Mesh(track(new THREE.ConeGeometry(0.72, 0.52, 16, 1, true)), darkWoodMat);
      shade.position.set(lx, 7.1, -5.6);
      root.add(shade);
      const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 10, 8)), bulbMat);
      bulb.position.set(lx, 6.88, -5.6);
      root.add(bulb);
    }

    // Cozy warm interior windows on right wall
    const winGlass = track(
      new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#7dd3fc', emissiveIntensity: 0.38, roughness: 0.12 })
    );
    lampLights.push(winGlass);
    for (const wz of [-6.5, -1.5, 3.5]) {
      const frame = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 3.6, 2.8)), darkWoodMat);
      frame.position.set(13.15, 5.2, wz);
      root.add(frame);
      const pane = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 3.1, 2.3)), winGlass);
      pane.position.set(13.12, 5.2, wz);
      root.add(pane);
    }
  } else if (preset === 'mairie') {
    // Ground paved courtyard matching the TikTok reference
    const paveTex = track(createAshlarStoneTexture('#ece5d6', '#b8ad9a', 12, 12, maxAnisotropy));
    const paveMat = track(new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.78 }));
    const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(160, 160)), paveMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    root.add(ground);

    // Subtle red welcome runner leading to the grand steps
    const carpetMat = track(new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.9 }));
    const carpet = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 0.04, 10.5)), carpetMat);
    carpet.position.set(0, 0.02, -1.5);
    carpet.receiveShadow = true;
    root.add(carpet);

    // Cream ashlar limestone monumental facade
    const stoneTex = track(createAshlarStoneTexture('#f5efe0', '#c7bda8', 4, 2, maxAnisotropy));
    const stoneMat = track(new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.76 }));
    const columnMat = track(new THREE.MeshStandardMaterial({ color: '#fbf8f0', roughness: 0.56 }));
    const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.78 }));
    const shutterMat = track(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.52 }));
    const glassMat = track(
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', emissive: '#60a5fa', emissiveIntensity: 0.14, roughness: 0.12, metalness: 0.6 })
    );
    lampLights.push(glassMat);

    // Main civic building body
    const facade = new THREE.Mesh(track(new THREE.BoxGeometry(30, 13.5, 9)), stoneMat);
    facade.position.set(0, 6.75, -14.5);
    facade.castShadow = true;
    facade.receiveShadow = true;
    root.add(facade);

    // Grand stone steps (front stairs)
    const stepMat = track(new THREE.MeshStandardMaterial({ color: '#e8e0cf', roughness: 0.7 }));
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(track(new THREE.BoxGeometry(26, 0.28, 1.0 + (4 - s) * 0.95)), stepMat);
      step.position.set(0, 0.14 + s * 0.28, -8.2 - s * 0.45);
      step.receiveShadow = true;
      step.castShadow = true;
      root.add(step);
    }

    // 6 tall fluted-look classical white columns with bases & capitals
    const colPositions = [-10.5, -6.3, -2.1, 2.1, 6.3, 10.5];
    const shaftGeo = track(new THREE.CylinderGeometry(0.56, 0.66, 9.6, 16));
    const baseGeo = track(new THREE.BoxGeometry(1.65, 0.65, 1.65));
    const capGeo = track(new THREE.BoxGeometry(1.82, 0.72, 1.82));
    for (const cx of colPositions) {
      const base = new THREE.Mesh(baseGeo, columnMat);
      base.position.set(cx, 1.72, -8.9);
      base.castShadow = true;
      root.add(base);
      const shaft = new THREE.Mesh(shaftGeo, columnMat);
      shaft.position.set(cx, 6.8, -8.9);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      root.add(shaft);
      const cap = new THREE.Mesh(capGeo, columnMat);
      cap.position.set(cx, 11.75, -8.9);
      cap.castShadow = true;
      root.add(cap);
    }

    // Entablature & classical triangular pediment
    const entablature = new THREE.Mesh(track(new THREE.BoxGeometry(28.5, 1.45, 3.2)), columnMat);
    entablature.position.set(0, 12.82, -9.5);
    entablature.castShadow = true;
    root.add(entablature);

    const mairieSignTex = track(createSignTexture('RÉPUBLIQUE · MAIRIE', '#f5efe0', '#1e293b', maxAnisotropy));
    const mairieSign = new THREE.Mesh(
      track(new THREE.BoxGeometry(12.2, 1.1, 0.16)),
      track(new THREE.MeshStandardMaterial({ map: mairieSignTex, roughness: 0.52 }))
    );
    mairieSign.position.set(0, 12.85, -7.82);
    root.add(mairieSign);

    const pedimentShape = new THREE.Shape();
    pedimentShape.moveTo(-14.2, 0);
    pedimentShape.lineTo(14.2, 0);
    pedimentShape.lineTo(0, 4.1);
    pedimentShape.closePath();
    const pedimentGeo = track(new THREE.ExtrudeGeometry(pedimentShape, { depth: 3.1, bevelEnabled: false }));
    const pediment = new THREE.Mesh(pedimentGeo, stoneMat);
    pediment.position.set(0, 13.55, -11.05);
    pediment.castShadow = true;
    root.add(pediment);

    // Tall grand double entrance door
    const doorWood = track(new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.5 }));
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 5.2, 0.25)), doorWood);
    door.position.set(0, 4.0, -9.95);
    root.add(door);
    const doorGold = track(new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.9, roughness: 0.22 }));
    for (const hx of [-0.32, 0.32]) {
      const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.55, 0.16)), doorGold);
      handle.position.set(hx, 3.55, -9.78);
      root.add(handle);
    }

    // Upper & lower windows with cobalt-blue shutters & wrought-iron balconies (exact reference vibe!)
    for (const wx of [-8.4, -4.2, 0, 4.2, 8.4]) {
      const winYList = wx === 0 ? [9.1] : [4.6, 9.1];
      for (const wy of winYList) {
        const win = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 2.85, 0.18)), glassMat);
        win.position.set(wx, wy, -9.92);
        root.add(win);
        // Blue shutters flanking window
        for (const sx of [-1.22, 1.22]) {
          const shutter = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 2.85, 0.14)), shutterMat);
          shutter.position.set(wx + sx, wy, -9.85);
          root.add(shutter);
        }
        // Black wrought-iron balcony railing
        if (wy > 7) {
          const ledge = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 0.16, 0.72)), columnMat);
          ledge.position.set(wx, wy - 1.48, -9.62);
          root.add(ledge);
          const topRail = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 0.08, 0.08)), darkMetalMat);
          topRail.position.set(wx, wy - 0.58, -9.32);
          root.add(topRail);
          for (let b = -6; b <= 6; b++) {
            const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.88, 0.06)), darkMetalMat);
            bar.position.set(wx + b * 0.21, wy - 1.02, -9.32);
            root.add(bar);
          }
        }
      }
    }

    // Tricolor French flag above the entrance
    const flagColors = ['#1d4ed8', '#f8fafc', '#dc2626'];
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.08, 3.8, 8)), darkMetalMat);
    pole.position.set(0, 15.8, -7.8);
    pole.rotation.x = 0.25;
    root.add(pole);
    flagColors.forEach((fc, idx) => {
      const band = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.9, 1.65, 0.06)),
        track(new THREE.MeshStandardMaterial({ color: fc, roughness: 0.75 }))
      );
      band.position.set((idx - 1) * 0.9, 16.5, -7.25);
      root.add(band);
    });

    // Classic planters with manicured topiary spheres flanking the stairs
    const planterMat = track(new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.7 }));
    const foliageMat = track(new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 }));
    for (const px of [-7.5, 7.5]) {
      const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.85, 0.65, 1.0, 12)), planterMat);
      pot.position.set(px, 0.5, -4.4);
      pot.castShadow = true;
      root.add(pot);
      const shrub = new THREE.Mesh(track(new THREE.SphereGeometry(0.95, 14, 12)), foliageMat);
      shrub.position.set(px, 1.68, -4.4);
      shrub.castShadow = true;
      root.add(shrub);
    }

    // Classic black courtyard lamps
    const bulbMat = track(
      new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.65, roughness: 0.25 })
    );
    lampLights.push(bulbMat);
    for (const lx of [-11.5, 11.5]) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.18, 5.2, 8)), darkMetalMat);
      post.position.set(lx, 2.6, -2.5);
      post.castShadow = true;
      root.add(post);
      const globe = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 12, 10)), bulbMat);
      globe.position.set(lx, 5.45, -2.5);
      root.add(globe);
    }
  } else if (preset === 'palais') {
    // Veined white marble floor matching the royal palace reference
    const marbleTex = track(createMarbleTexture(6, 6, maxAnisotropy));
    const floorMat = track(
      new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.16, metalness: 0.08 })
    );
    const floor = new THREE.Mesh(track(new THREE.BoxGeometry(38, 0.2, 36)), floorMat);
    floor.position.set(0, -0.1, -6);
    floor.receiveShadow = true;
    root.add(floor);

    // Rich crimson red carpet with gold border trims
    const goldMat = track(
      new THREE.MeshPhysicalMaterial({ color: '#eab308', metalness: 0.92, roughness: 0.18, clearcoat: 0.5 })
    );
    const carpetMat = track(new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.88 }));
    const carpet = new THREE.Mesh(track(new THREE.BoxGeometry(6.6, 0.06, 22)), carpetMat);
    carpet.position.set(0, 0.03, -1);
    carpet.receiveShadow = true;
    root.add(carpet);
    for (const gx of [-3.42, 3.42]) {
      const trim = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.07, 22)), goldMat);
      trim.position.set(gx, 0.035, -1);
      root.add(trim);
    }

    // Glowing golden floor ring emblem in the center of the hall
    const ringMat = track(
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#eab308', emissiveIntensity: 0.65, roughness: 0.2 })
    );
    lampLights.push(ringMat);
    const royalRing = new THREE.Mesh(track(new THREE.RingGeometry(3.8, 4.1, 48)), ringMat);
    royalRing.rotation.x = -Math.PI / 2;
    royalRing.position.set(0, 0.075, -1.2);
    root.add(royalRing);

    // Ivory palace walls with gold moldings
    const wallMat = track(new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.62 }));
    const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(38, 15, 0.8)), wallMat);
    backWall.position.set(0, 7.5, -12.5);
    backWall.receiveShadow = true;
    root.add(backWall);
    const sideL = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 15, 30)), wallMat);
    sideL.position.set(-15, 7.5, -1);
    root.add(sideL);
    const sideR = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 15, 30)), wallMat);
    sideR.position.set(15, 7.5, -1);
    root.add(sideR);

    // Towering white & gold paneled double royal doors (centerpiece from reference!)
    const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(7.6, 10.6, 0.4)), goldMat);
    doorFrame.position.set(0, 5.3, -12.02);
    root.add(doorFrame);
    const doorWhiteMat = track(new THREE.MeshStandardMaterial({ color: '#fefdfb', roughness: 0.35, metalness: 0.05 }));
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(track(new THREE.BoxGeometry(3.45, 9.9, 0.28)), doorWhiteMat);
      leaf.position.set(side * 1.78, 4.95, -11.86);
      root.add(leaf);
      // Molded gold panels on each door leaf
      for (const py of [2.5, 5.4, 8.2]) {
        const panel = new THREE.Mesh(track(new THREE.BoxGeometry(2.45, 1.9, 0.1)), goldMat);
        panel.position.set(side * 1.78, py, -11.72);
        root.add(panel);
        const inner = new THREE.Mesh(track(new THREE.BoxGeometry(2.05, 1.5, 0.12)), doorWhiteMat);
        inner.position.set(side * 1.78, py, -11.7);
        root.add(inner);
      }
      const handle = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 12, 10)), goldMat);
      handle.position.set(side * 0.42, 4.4, -11.55);
      root.add(handle);
    }

    // Gold crest crown above the double doors
    const crestDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.15, 0.22, 24)), goldMat);
    crestDisc.rotation.x = Math.PI / 2;
    crestDisc.position.set(0, 11.45, -11.82);
    root.add(crestDisc);

    // Tall colonnade of marble & gold columns along both sides
    const colGeo = track(new THREE.CylinderGeometry(0.62, 0.68, 12.2, 18));
    for (const side of [-1, 1]) {
      for (const cz of [-10.2, -5.2, -0.2, 4.8]) {
        const x = side * 9.8;
        const base = new THREE.Mesh(track(new THREE.BoxGeometry(1.85, 0.75, 1.85)), goldMat);
        base.position.set(x, 0.375, cz);
        root.add(base);
        const col = new THREE.Mesh(colGeo, doorWhiteMat);
        col.position.set(x, 6.7, cz);
        col.castShadow = true;
        root.add(col);
        const cap = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.85, 1.9)), goldMat);
        cap.position.set(x, 12.9, cz);
        root.add(cap);
      }

      // Royal crimson & gold banners hanging on the back wall
      const banner = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 6.8, 0.12)), carpetMat);
      banner.position.set(side * 6.8, 7.6, -11.95);
      root.add(banner);
      const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.1, 2.9, 10)), goldMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(side * 6.8, 11.1, -11.88);
      root.add(rod);
      const emblem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.65, 0)), goldMat);
      emblem.position.set(side * 6.8, 8.2, -11.84);
      root.add(emblem);
    }

    // Grand chandelier overhead
    const chMat = track(
      new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fde68a', emissiveIntensity: 1.5, roughness: 0.1 })
    );
    lampLights.push(chMat);
    const chRing = new THREE.Mesh(track(new THREE.TorusGeometry(2.8, 0.14, 10, 32)), goldMat);
    chRing.rotation.x = Math.PI / 2;
    chRing.position.set(0, 11.2, -3.5);
    root.add(chRing);
    const chChain = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 8)), goldMat);
    chChain.position.set(0, 13.0, -3.5);
    root.add(chChain);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 10, 8)), chMat);
      bulb.position.set(Math.cos(a) * 2.8, 11.52, -3.5 + Math.sin(a) * 2.8);
      root.add(bulb);
    }
  } else if (preset === 'rue_marchande') {
    // Grass landscape with asphalt road, crosswalk & snow-capped mountain peak!
    const grassTex = track(createGrassTexture(maxAnisotropy));
    const grassMat = track(new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 }));
    const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(240, 240)), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    root.add(ground);

    const roadTex = track(createRoadTexture(maxAnisotropy));
    const roadMat = track(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88 }));
    const road = new THREE.Mesh(track(new THREE.PlaneGeometry(11.6, 120)), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -24);
    road.receiveShadow = true;
    root.add(road);

    const crosswalkTex = track(createCrosswalkTexture(maxAnisotropy));
    const crosswalk = new THREE.Mesh(
      track(new THREE.PlaneGeometry(11.2, 4.8)),
      track(
        new THREE.MeshStandardMaterial({
          map: crosswalkTex,
          roughness: 0.84,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      )
    );
    crosswalk.rotation.x = -Math.PI / 2;
    crosswalk.position.set(0, 0.015, -8.5);
    crosswalk.receiveShadow = true;
    root.add(crosswalk);

    const sidewalkTex = track(createSidewalkTexture(maxAnisotropy));
    const swMat = track(new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.85 }));
    for (const sx of [-9.0, 9.0]) {
      const sw = new THREE.Mesh(track(new THREE.BoxGeometry(6.6, 0.18, 120)), swMat);
      sw.position.set(sx, 0.09, -24);
      sw.receiveShadow = true;
      root.add(sw);
    }

    // Brick & pastel detailed storefronts on right (GROCERY, BARBER, CAFÉ, BOUTIQUE)
    const brickTex = track(createBrickTexture('#7c4a32', '#c8beb3', 2, 1, maxAnisotropy));
    const brickMat = track(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 }));
    const whiteTrim = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 }));
    const winGlass = track(
      new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#7dd3fc', emissiveIntensity: 0.12, roughness: 0.16, metalness: 0.45 })
    );
    lampLights.push(winGlass);

    const barberTex = track(createBarberPoleTexture(maxAnisotropy));
    const barberPoleMat = track(new THREE.MeshStandardMaterial({ map: barberTex, roughness: 0.25, metalness: 0.1 }));
    let barberPoleMesh: THREE.Mesh | undefined;

    const shops = [
      { x: 13.8, z: -2.0, w: 6.4, h: 7.4, d: 8.6, wall: '#bbf7d0', roof: '#15803d', sign: 'GROCERY', signBg: '#166534', awning: ['#16a34a', '#ffffff'], hasFlower: true },
      { x: 13.8, z: -12.0, w: 6.4, h: 7.0, d: 8.4, wall: '#f8fafc', roof: '#dc2626', sign: 'BARBER', signBg: '#b91c1c', awning: ['#dc2626', '#ffffff'], hasBarber: true },
      { x: 13.8, z: -22.2, w: 6.4, h: 8.0, d: 8.8, wall: '#fde68a', roof: '#b45309', sign: 'CAFÉ', signBg: '#92400e', awning: ['#f59e0b', '#fffbeb'] },
      { x: 13.8, z: -32.8, w: 6.4, h: 7.2, d: 8.4, wall: '#bfdbfe', roof: '#1d4ed8', sign: 'BOUTIQUE', signBg: '#1e3a8a', awning: ['#2563eb', '#ffffff'] },
    ];

    for (const s of shops) {
      const g = new THREE.Group();
      g.position.set(s.x, 0, s.z);
      // Brick lower base + pastel upper facade
      const base = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, 2.8, s.d)), brickMat);
      base.position.y = 1.4;
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);
      const upper = new THREE.Mesh(
        track(new THREE.BoxGeometry(s.w, s.h - 2.8, s.d)),
        track(new THREE.MeshStandardMaterial({ color: s.wall, roughness: 0.78 }))
      );
      upper.position.y = 2.8 + (s.h - 2.8) / 2;
      upper.castShadow = true;
      upper.receiveShadow = true;
      g.add(upper);

      // Cornice roof trim
      const cornice = new THREE.Mesh(
        track(new THREE.BoxGeometry(s.w + 0.5, 0.5, s.d + 0.4)),
        track(new THREE.MeshStandardMaterial({ color: s.roof, roughness: 0.65 }))
      );
      cornice.position.y = s.h + 0.25;
      g.add(cornice);

      // Awning
      const aTex = track(createAwningTexture(s.awning[0], s.awning[1], maxAnisotropy));
      const awning = new THREE.Mesh(
        track(new THREE.BoxGeometry(2.1, 0.16, s.d - 1.0)),
        track(new THREE.MeshStandardMaterial({ map: aTex, roughness: 0.75 }))
      );
      awning.position.set(-s.w / 2 - 0.85, 3.05, 0);
      awning.rotation.z = 0.28;
      awning.castShadow = true;
      g.add(awning);

      // Crisp shop sign
      const sTex = track(createSignTexture(s.sign, s.signBg, '#ffffff', maxAnisotropy));
      const sign = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.16, 0.95, 4.4)),
        track(new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.45 }))
      );
      sign.position.set(-s.w / 2 - 0.12, 4.05, 0);
      g.add(sign);

      // Ground-floor display window
      const disp = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 1.9, 4.2)), winGlass);
      disp.position.set(-s.w / 2 - 0.06, 1.55, 0);
      g.add(disp);

      // Upper windows with white frames & optional flower boxes
      for (const wz of [-2.2, 2.2]) {
        const wFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 1.7, 1.5)), whiteTrim);
        wFrame.position.set(-s.w / 2 - 0.06, 5.6, wz);
        g.add(wFrame);
        const wPane = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 1.35, 1.15)), winGlass);
        wPane.position.set(-s.w / 2 - 0.08, 5.6, wz);
        g.add(wPane);
        if (s.hasFlower) {
          const box = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.45, 0.3, 1.4)),
            track(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 }))
          );
          box.position.set(-s.w / 2 - 0.25, 4.72, wz);
          g.add(box);
          const fl = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.38, 0.24, 1.2)),
            track(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.7 }))
          );
          fl.position.set(-s.w / 2 - 0.25, 4.98, wz);
          g.add(fl);
        }
      }

      if (s.hasBarber) {
        const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.22, 1.45, 14)), barberPoleMat);
        pole.position.set(-s.w / 2 - 0.55, 2.25, 3.2);
        g.add(pole);
        barberPoleMesh = pole;
      }

      root.add(g);
    }

    // Opposite side: colorful pitched-roof suburban houses matching the reference
    const houseConfigs = [
      { z: -2, body: '#fed7aa', roof: '#c2410c', door: '#1d4ed8' },
      { z: -13, body: '#dbeafe', roof: '#1e3a8a', door: '#dc2626' },
      { z: -24, body: '#fef08a', roof: '#b45309', door: '#15803d' },
      { z: -35, body: '#fbcfe8', roof: '#9d174d', door: '#334155' },
    ];
    for (const h of houseConfigs) {
      const hg = new THREE.Group();
      hg.position.set(-14.2, 0, h.z);
      const body = new THREE.Mesh(
        track(new THREE.BoxGeometry(6.8, 4.6, 7.6)),
        track(new THREE.MeshStandardMaterial({ color: h.body, roughness: 0.82 }))
      );
      body.position.y = 2.3;
      body.castShadow = true;
      body.receiveShadow = true;
      hg.add(body);
      const roof = new THREE.Mesh(
        track(new THREE.ConeGeometry(5.8, 2.6, 4)),
        track(new THREE.MeshStandardMaterial({ color: h.roof, roughness: 0.72 }))
      );
      roof.position.y = 5.9;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      hg.add(roof);
      const door = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.18, 2.1, 1.2)),
        track(new THREE.MeshStandardMaterial({ color: h.door, roughness: 0.55 }))
      );
      door.position.set(3.45, 1.05, 0);
      hg.add(door);
      for (const wz of [-2.1, 2.1]) {
        const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 1.2, 1.2)), winGlass);
        win.position.set(3.45, 2.6, wz);
        hg.add(win);
      }
      root.add(hg);
    }

    // Lush organic branching roadside trees
    const rBarkTex = track(createBarkTexture(maxAnisotropy));
    const rBarkBumpTex = track(createBarkBumpTexture(maxAnisotropy));
    const rCanopyTex = track(createLeafCanopyTexture('#2e8b57', '#65c466', maxAnisotropy));
    const trunkMat = track(
      new THREE.MeshStandardMaterial({
        map: rBarkTex,
        bumpMap: rBarkBumpTex,
        bumpScale: 0.045,
        roughness: 0.94,
      })
    );
    const foliageMat = track(new THREE.MeshStandardMaterial({ map: rCanopyTex, roughness: 0.86 }));
    const foliageHiMat = track(new THREE.MeshStandardMaterial({ map: rCanopyTex, color: '#d9f99d', roughness: 0.82 }));
    for (let z = -42; z <= 4; z += 11) {
      for (const sx of [-7.8, 7.8]) {
        if (sx > 0 && z > -36 && z < 2) continue;
        const tree = buildRealisticShadeTree(
          trunkMat,
          foliageMat,
          foliageHiMat,
          0.95 + (Math.abs(z) % 3) * 0.08,
          sx * 0.3 + z * 0.41
        );
        tree.position.set(sx, 0, z);
        tree.rotation.y = z * 0.5 + sx;
        tree.traverse((child) => {
          if (child instanceof THREE.Mesh) track(child.geometry);
        });
        root.add(tree);
      }
    }

    // Distant iconic snow-capped mountain peak!
    const rockMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92 }));
    const snowMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 }));
    const mtn = new THREE.Mesh(track(new THREE.ConeGeometry(28, 34, 8)), rockMat);
    mtn.position.set(-16, 16, -78);
    root.add(mtn);
    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(10.6, 13, 8)), snowMat);
    cap.position.set(-16, 26.6, -78);
    root.add(cap);
    const mtn2 = new THREE.Mesh(track(new THREE.ConeGeometry(22, 24, 8)), rockMat);
    mtn2.position.set(22, 11, -82);
    root.add(mtn2);

    // Classic black streetlamps
    const poleMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.65 }));
    const lampMat = track(new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.35 }));
    lampLights.push(lampMat);
    for (const z of [-2, -16, -30]) {
      for (const sx of [-6.4, 6.4]) {
        const p = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8)), poleMat);
        p.position.set(sx, 2.6, z);
        root.add(p);
        const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 10, 8)), lampMat);
        bulb.position.set(sx, 5.35, z);
        root.add(bulb);
      }
    }

    updateFn = (_time, dt) => {
      if (barberPoleMesh) {
        barberPoleMesh.rotation.y += dt * 3.2;
      }
    };
  } else if (preset === 'fete_nuit') {
    // Cobblestone European night festival street with string lights & animated fireworks!
    const cobbleTex = track(createAshlarStoneTexture('#334155', '#0f172a', 10, 14, maxAnisotropy));
    const floorMat = track(new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.56, metalness: 0.12 }));
    const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(160, 160)), floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    root.add(ground);

    // Multi-story illuminated European facades on both sides
    const facadeColors = ['#475569', '#57534e', '#44403c', '#3b3d4f'];
    const glowWinMat = track(
      new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 1.15, roughness: 0.25 })
    );
    lampLights.push(glowWinMat);

    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const bz = 2 - i * 11.5;
        const bh = 9.5 + (i % 2) * 3.2;
        const body = new THREE.Mesh(
          track(new THREE.BoxGeometry(7.2, bh, 10.6)),
          track(new THREE.MeshStandardMaterial({ color: facadeColors[i % facadeColors.length], roughness: 0.85 }))
        );
        body.position.set(side * 12.2, bh / 2, bz);
        body.castShadow = true;
        body.receiveShadow = true;
        root.add(body);

        // Warm lit awning/shopfront on ground level
        const shopAwning = new THREE.Mesh(
          track(new THREE.BoxGeometry(1.8, 0.2, 8.2)),
          track(
            new THREE.MeshStandardMaterial({
              color: (i + (side > 0 ? 1 : 0)) % 2 === 0 ? '#dc2626' : '#d97706',
              roughness: 0.72,
            })
          )
        );
        shopAwning.position.set(side * 7.8, 3.1, bz);
        shopAwning.rotation.z = side * 0.25;
        root.add(shopAwning);

        // Glowing upper windows
        for (const wy of [5.2, 8.0]) {
          if (wy > bh - 1.2) continue;
          for (const wz of [-3.0, 0, 3.0]) {
            const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 1.55, 1.25)), glowWinMat);
            win.position.set(side * 8.56, wy, bz + wz);
            root.add(win);
          }
        }
      }
    }

    // Crisscrossing overhead festive string lights!
    const wireMat = track(new THREE.MeshBasicMaterial({ color: '#0f172a' }));
    const bulbColors = ['#fde047', '#fb7185', '#38bdf8', '#4ade80', '#f97316', '#c084fc'];
    const bulbMats = bulbColors.map((col) => {
      const m = track(
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.0, roughness: 0.2 })
      );
      lampLights.push(m);
      return m;
    });
    const bulbGeo = track(new THREE.SphereGeometry(0.19, 8, 8));
    for (let s = 0; s < 5; s++) {
      const zA = 2 - s * 7.2;
      const zB = zA - (s % 2 === 0 ? 3.2 : -3.2);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-8.6, 8.4, zA),
        new THREE.Vector3(0, 6.75, (zA + zB) * 0.5),
        new THREE.Vector3(8.6, 8.4, zB),
      ]);
      root.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 16, 0.035, 4, false)), wireMat));
      for (let b = 1; b <= 9; b++) {
        const pt = curve.getPoint(b / 10);
        const bulb = new THREE.Mesh(bulbGeo, bulbMats[(s * 3 + b) % bulbMats.length]);
        bulb.position.copy(pt);
        root.add(bulb);
      }
    }

    // Animated firework bursts in the night sky!
    const bursts: FireworkBurst[] = [];
    const sparkGeo = track(new THREE.SphereGeometry(0.24, 6, 6));
    const configs = [
      { pos: new THREE.Vector3(-8, 16, -34), col: '#fbbf24', phase: 0.0, period: 3.6 },
      { pos: new THREE.Vector3(9, 19, -38), col: '#f43f5e', phase: 1.2, period: 4.1 },
      { pos: new THREE.Vector3(0, 21, -44), col: '#38bdf8', phase: 2.4, period: 3.8 },
      { pos: new THREE.Vector3(-15, 18, -42), col: '#a855f7', phase: 0.7, period: 4.4 },
    ];
    for (const c of configs) {
      const bg = new THREE.Group();
      bg.position.copy(c.pos);
      const mat = track(new THREE.MeshBasicMaterial({ color: c.col, transparent: true, opacity: 0.9 }));
      const particles: FireworkBurst['particles'] = [];
      for (let i = 0; i < 24; i++) {
        const theta = (i / 24) * Math.PI * 2;
        const phi = ((i * 7) % 11) / 11 * Math.PI - Math.PI / 2;
        const dir = new THREE.Vector3(
          Math.cos(phi) * Math.cos(theta),
          Math.sin(phi),
          Math.cos(phi) * Math.sin(theta)
        ).normalize();
        const mesh = new THREE.Mesh(sparkGeo, mat);
        bg.add(mesh);
        particles.push({ mesh, dir, speed: 4.8 + (i % 4) * 1.1 });
      }
      root.add(bg);
      bursts.push({
        group: bg,
        particles,
        material: mat,
        phase: c.phase,
        period: c.period,
        baseColor: new THREE.Color(c.col),
        origin: c.pos,
      });
    }

    updateFn = (time) => {
      for (const b of bursts) {
        const local = ((time + b.phase) % b.period) / b.period;
        if (local < 0.25) {
          // Rising trail
          const t = local / 0.25;
          b.material.opacity = 0.85;
          b.group.position.set(b.origin.x, 4 + t * (b.origin.y - 4), b.origin.z);
          b.particles.forEach((p, idx) => {
            p.mesh.visible = idx === 0;
            p.mesh.position.set(0, 0, 0);
          });
        } else {
          // Blooming & fading starburst
          const t = (local - 0.25) / 0.75;
          const ease = 1 - Math.pow(1 - t, 3);
          b.group.position.copy(b.origin);
          b.material.opacity = Math.max(0, 1 - t * 1.05);
          for (const p of b.particles) {
            p.mesh.visible = true;
            p.mesh.position.copy(p.dir).multiplyScalar(ease * p.speed);
            p.mesh.position.y -= t * t * 2.2;
          }
        }
      }
      // Subtle twinkle on string lights
      bulbMats.forEach((m, i) => {
        m.emissiveIntensity = 1.65 + Math.sin(time * 4.5 + i * 1.2) * 0.45;
      });
    };
  } else {
    // 'snack' — Cozy Snack / Cuisine intérieure with burgers, cheese wheels & orange curtains!
    const tileTex = track(createTileFloorTexture('#e7e0d2', '#d6cdc0', '#b4a99a', 4, 5, 5, maxAnisotropy));
    const floor = new THREE.Mesh(
      track(new THREE.BoxGeometry(36, 0.2, 34)),
      track(new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.42 }))
    );
    floor.position.set(0, -0.1, -5);
    floor.receiveShadow = true;
    root.add(floor);

    const wallMat = track(new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.88 }));
    const backsplashTex = track(createTileFloorTexture('#fefce8', '#f5f0dc', '#cbd5e1', 8, 4, 1, maxAnisotropy));
    const backsplashMat = track(new THREE.MeshStandardMaterial({ map: backsplashTex, roughness: 0.35 }));
    const woodTex = track(createWoodFloorTexture('#9a5b2c', '#6b3b18', 2, 1, maxAnisotropy));
    const woodMat = track(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.6 }));

    // Back wall with evening window opening look
    const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(36, 12, 0.6)), wallMat);
    backWall.position.set(0, 6, -11.5);
    backWall.receiveShadow = true;
    root.add(backWall);

    const sideL = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 12, 26)), wallMat);
    sideL.position.set(-13.5, 6, -1);
    root.add(sideL);
    const sideR = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 12, 26)), wallMat);
    sideR.position.set(13.5, 6, -1);
    root.add(sideR);

    // Tiled backsplash strip behind the counter
    const backsplash = new THREE.Mesh(track(new THREE.BoxGeometry(27, 2.2, 0.14)), backsplashMat);
    backsplash.position.set(0, 2.75, -11.15);
    root.add(backsplash);

    // Tall window with brass rod & pleated orange curtains (signature TikTok snack reference!)
    const duskGlass = track(
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', emissive: '#3b82f6', emissiveIntensity: 0.35, roughness: 0.12 })
    );
    lampLights.push(duskGlass);
    const winPane = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 4.6, 0.18)), duskGlass);
    winPane.position.set(4.5, 5.4, -11.12);
    root.add(winPane);
    const brassMat = track(new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.85, roughness: 0.25 }));
    const curtainRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 8.8, 10)), brassMat);
    curtainRod.rotation.z = Math.PI / 2;
    curtainRod.position.set(4.5, 8.15, -10.8);
    root.add(curtainRod);
    const curtainMat = track(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.88 }));
    for (const side of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        const pleat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.32, 5.2, 10)), curtainMat);
        pleat.position.set(4.5 + side * (2.6 + f * 0.48), 5.5, -10.72);
        root.add(pleat);
      }
    }

    // Menu board on the left side of back wall
    const menuTex = track(
      createMenuBoardTexture(
        'SNACK MENU',
        ['Burger Royal .............. 6,50 €', 'Double Cheese ............. 7,90 €', 'Frites croustillantes ..... 3,00 €', 'Boisson fraîche ........... 2,00 €'],
        maxAnisotropy
      )
    );
    const menu = new THREE.Mesh(
      track(new THREE.BoxGeometry(6.2, 3.0, 0.18)),
      track(new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.6 }))
    );
    menu.position.set(-5.2, 5.9, -11.08);
    root.add(menu);

    // Kitchen wall shelf with sauce bottles
    const wallShelf = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 0.16, 0.9)), woodMat);
    wallShelf.position.set(-5.2, 3.8, -10.7);
    root.add(wallShelf);
    const jarColors = ['#dc2626', '#facc15', '#16a34a', '#ea580c', '#f8fafc'];
    jarColors.forEach((col, i) => {
      const bottle = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.16, 0.18, 0.68, 10)),
        track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 }))
      );
      bottle.position.set(-7.2 + i * 0.98, 4.22, -10.65);
      root.add(bottle);
    });

    // Wide wooden kitchen counter with stone top
    const counter = new THREE.Mesh(track(new RoundedBoxGeometry(15.5, 1.5, 2.3, 1, 0.05)), woodMat);
    counter.position.set(0, 0.75, -6.4);
    counter.castShadow = true;
    counter.receiveShadow = true;
    root.add(counter);
    const top = new THREE.Mesh(
      track(new THREE.BoxGeometry(15.8, 0.16, 2.5)),
      track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.28, metalness: 0.05 }))
    );
    top.position.set(0, 1.56, -6.4);
    top.receiveShadow = true;
    root.add(top);

    // Procedural 3D Burgers on the counter!
    const bunMat = track(new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.72 }));
    const pattyMat = track(new THREE.MeshStandardMaterial({ color: '#5c2810', roughness: 0.85 }));
    const lettuceMat = track(new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.68 }));
    const cheeseMat = track(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 }));
    const plateMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25 }));

    for (const bx of [-4.6, -2.6, -0.6]) {
      const plate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.62, 0.48, 0.08, 16)), plateMat);
      plate.position.set(bx, 1.68, -6.2);
      root.add(plate);
      const botBun = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.4, 0.16, 14)), bunMat);
      botBun.position.set(bx, 1.79, -6.2);
      root.add(botBun);
      const patty = new THREE.Mesh(track(new THREE.CylinderGeometry(0.44, 0.44, 0.14, 14)), pattyMat);
      patty.position.set(bx, 1.94, -6.2);
      root.add(patty);
      const cheese = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.05, 0.76)), cheeseMat);
      cheese.position.set(bx, 2.03, -6.2);
      cheese.rotation.y = 0.25;
      root.add(cheese);
      const lettuce = new THREE.Mesh(track(new THREE.CylinderGeometry(0.48, 0.45, 0.07, 10)), lettuceMat);
      lettuce.position.set(bx, 2.09, -6.2);
      root.add(lettuce);
      const topBun = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
        bunMat
      );
      topBun.position.set(bx, 2.12, -6.2);
      root.add(topBun);
    }

    // Stacked golden cheese wheels on the right of the counter!
    for (let s = 0; s < 3; s++) {
      const wheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.88 - s * 0.08, 0.88 - s * 0.08, 0.46, 20)), cheeseMat);
      wheel.position.set(4.2, 1.87 + s * 0.47, -6.3);
      wheel.castShadow = true;
      root.add(wheel);
    }

    // Warm pendant lights above the counter
    const bulbMat = track(
      new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fbbf24', emissiveIntensity: 1.45, roughness: 0.2 })
    );
    lampLights.push(bulbMat);
    const cordMat = track(new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.6 }));
    for (const lx of [-4.5, 0, 4.5]) {
      const cord = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 3.8, 6)), cordMat);
      cord.position.set(lx, 8.6, -6.2);
      root.add(cord);
      const shade = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.75, 0.56, 16, 1, true)),
        track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.6 }))
      );
      shade.position.set(lx, 6.75, -6.2);
      root.add(shade);
      const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 10, 8)), bulbMat);
      bulb.position.set(lx, 6.5, -6.2);
      root.add(bulb);
    }
  }

  return {
    root,
    fountainJets,
    lampLights,
    palmCrowns,
    update: updateFn,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
