import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { CustomAssetPart, SceneObject, ScenePresetId } from '../types/studio';
import { buildRealisticPalmTree, buildRealisticShadeTree, type EnvironmentRig } from './models';
import { buildSculptedMeshFromRecipe, type SculptRecipe } from './sculpt';
import {
  createBarkBumpTexture,
  createBarkTexture,
  createChalkboardTexture,
  createClockTexture,
  createLeafCanopyTexture,
  createPalmBarkTexture,
  createPalmFrondTexture,
  createPosterTexture,
  createSignTexture,
  createTileFloorTexture,
  createWoodFloorTexture,
} from './textures';

let propBarkTex: THREE.CanvasTexture | null = null;
let propBarkBumpTex: THREE.CanvasTexture | null = null;
let propPalmBarkTex: THREE.CanvasTexture | null = null;
let propLeafCanopyTex: THREE.CanvasTexture | null = null;
let propPalmFrondTex: THREE.CanvasTexture | null = null;

function ensurePropNatureTextures() {
  if (!propBarkTex) propBarkTex = createBarkTexture(4);
  if (!propBarkBumpTex) propBarkBumpTex = createBarkBumpTexture(4);
  if (!propPalmBarkTex) propPalmBarkTex = createPalmBarkTexture(4);
  if (!propLeafCanopyTex) propLeafCanopyTex = createLeafCanopyTexture('#2e8b57', '#65c466', 4);
  if (!propPalmFrondTex) propPalmFrondTex = createPalmFrondTexture(4);
  return {
    bark: propBarkTex,
    barkBump: propBarkBumpTex,
    palmBark: propPalmBarkTex,
    leafCanopy: propLeafCanopyTex,
    palmFrond: propPalmFrondTex,
  };
}

export interface SceneObjectRig {
  id: string;
  data: SceneObject;
  root: THREE.Group;
  colorMat: THREE.MeshStandardMaterial;
  hitbox: THREE.Mesh;
  ring: THREE.Mesh;
  dispose: () => void;
}

/** Crée les 4 décors spécialisés : Salle de classe (réaliste), Salon, Scène de concert, Terrain de foot */
export function createSpecialEnvironment(
  preset: Extract<ScenePresetId, 'classe' | 'salon' | 'concert' | 'foot'>,
  maxAnisotropy: number
): EnvironmentRig {
  const root = new THREE.Group();
  const disposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];
  const palmCrowns: THREE.Object3D[] = [];
  const fountainJets: THREE.Mesh[] = [];
  const lampLights: THREE.MeshStandardMaterial[] = [];

  const track = <T extends THREE.Texture | THREE.Material | THREE.BufferGeometry>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  if (preset === 'classe') {
    // Bright polished ivory tiled floor (matching the realistic TikTok classroom reference)
    const floorTex = track(
      createTileFloorTexture('#f2ede1', '#ebe4d6', '#cbc2b2', 4, 6, 6, maxAnisotropy)
    );
    const floorMat = track(
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.28, metalness: 0.04 })
    );
    const floor = new THREE.Mesh(track(new THREE.BoxGeometry(36, 0.2, 34)), floorMat);
    floor.position.set(0, -0.1, -5);
    floor.receiveShadow = true;
    root.add(floor);

    // Cream classroom walls with subtle wooden dado rail & baseboards
    const wallMat = track(new THREE.MeshStandardMaterial({ color: '#f6f2e9', roughness: 0.88 }));
    const lowerWallMat = track(new THREE.MeshStandardMaterial({ color: '#e6e0d4', roughness: 0.86 }));
    const woodTex = track(createWoodFloorTexture('#c48a4f', '#8e5a2b', 2, 1, maxAnisotropy));
    const deskWoodMat = track(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.56 }));
    const frameWoodMat = track(new THREE.MeshStandardMaterial({ color: '#9c5a22', roughness: 0.62 }));
    const trimMat = track(new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.68 }));

    const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(36, 11.2, 0.6)), wallMat);
    backWall.position.set(0, 5.6, -12.2);
    backWall.receiveShadow = true;
    root.add(backWall);
    const sideWallL = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 11.2, 28)), wallMat);
    sideWallL.position.set(-14, 5.6, -1);
    sideWallL.receiveShadow = true;
    root.add(sideWallL);
    const sideWallR = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 11.2, 28)), wallMat);
    sideWallR.position.set(14, 5.6, -1);
    sideWallR.receiveShadow = true;
    root.add(sideWallR);

    // Lower painted wainscot & baseboard
    const backLower = new THREE.Mesh(track(new THREE.BoxGeometry(28, 2.2, 0.14)), lowerWallMat);
    backLower.position.set(0, 1.1, -11.84);
    backLower.receiveShadow = true;
    root.add(backLower);
    const dadoRail = new THREE.Mesh(track(new THREE.BoxGeometry(28, 0.14, 0.22)), trimMat);
    dadoRail.position.set(0, 2.22, -11.8);
    root.add(dadoRail);

    // Acoustic grid ceiling & cool-white fluorescent ceiling panels
    const ceilTex = track(
      createTileFloorTexture('#f8fafc', '#f1f5f9', '#cbd5e1', 4, 5, 5, maxAnisotropy)
    );
    const ceilMat = track(new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.9 }));
    const ceiling = new THREE.Mesh(track(new THREE.BoxGeometry(29, 0.3, 28)), ceilMat);
    ceiling.position.set(0, 9.6, -1);
    root.add(ceiling);

    const panelMat = track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#e0f2fe',
        emissiveIntensity: 1.05,
        roughness: 0.2,
      })
    );
    lampLights.push(panelMat);
    for (const lx of [-6.5, 0, 6.5]) {
      for (const lz of [-7.5, -1.5]) {
        const fixture = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.12, 1.15)), panelMat);
        fixture.position.set(lx, 9.42, lz);
        root.add(fixture);
      }
    }

    // Large detailed wooden-framed green chalkboard with chalk notes & ledge
    const chalkTex = track(createChalkboardTexture(maxAnisotropy));
    const board = new THREE.Mesh(
      track(new THREE.BoxGeometry(12.2, 4.3, 0.12)),
      track(new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.72 }))
    );
    board.position.set(0, 4.75, -11.72);
    root.add(board);

    const bTop = new THREE.Mesh(track(new THREE.BoxGeometry(12.6, 0.24, 0.24)), frameWoodMat);
    bTop.position.set(0, 6.98, -11.68);
    root.add(bTop);
    const bBot = new THREE.Mesh(track(new THREE.BoxGeometry(12.6, 0.24, 0.42)), frameWoodMat);
    bBot.position.set(0, 2.52, -11.58);
    root.add(bBot);
    for (const sx of [-6.18, 6.18]) {
      const side = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 4.65, 0.24)), frameWoodMat);
      side.position.set(sx, 4.75, -11.68);
      root.add(side);
    }
    // Chalk sticks & felt eraser on the ledge
    const chalkGeo = track(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 6));
    chalkGeo.rotateZ(Math.PI / 2);
    for (const [cx, col] of [[-1.8, '#f8fafc'], [-1.1, '#fde047'], [-0.5, '#f8fafc']] as const) {
      const c = new THREE.Mesh(
        chalkGeo,
        track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.95 }))
      );
      c.position.set(cx, 2.68, -11.46);
      root.add(c);
    }
    const eraser = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.45, 0.14, 0.22)),
      track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 }))
    );
    eraser.position.set(1.4, 2.7, -11.46);
    root.add(eraser);

    // Wall speaker box (iconic black rectangle top-left of board!)
    const speaker = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.55, 1.05, 0.36, 1, 0.03)),
      track(new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55 }))
    );
    speaker.position.set(-7.6, 7.65, -11.7);
    root.add(speaker);

    // Analog wall clock above the board
    const clockTex = track(createClockTexture(maxAnisotropy));
    const clock = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 24)),
      track(new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.35 }))
    );
    clock.rotation.x = Math.PI / 2;
    clock.position.set(0, 8.25, -11.76);
    root.add(clock);

    // Educational world poster & cork bulletin board on the right of chalkboard
    const posterTex = track(createPosterTexture('GÉOGRAPHIE', '#0284c7', maxAnisotropy));
    const poster = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.6, 3.2, 0.08)),
      track(new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.65 }))
    );
    poster.position.set(8.6, 5.1, -11.82);
    root.add(poster);

    const corkMat = track(new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.95 }));
    const boardR = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 2.4, 0.1)), corkMat);
    boardR.position.set(-9.2, 5.0, -11.82);
    root.add(boardR);
    const noteColors = ['#fde047', '#f9a8d4', '#86efac', '#bae6fd'];
    noteColors.forEach((nc, i) => {
      const note = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.7, 0.75, 0.04)),
        track(new THREE.MeshStandardMaterial({ color: nc, roughness: 0.9 }))
      );
      note.position.set(-10.05 + (i % 2) * 1.15, 5.5 - Math.floor(i / 2) * 1.0, -11.75);
      note.rotation.z = (i % 2 === 0 ? -1 : 1) * 0.08;
      root.add(note);
    });

    // Raised wooden estrade stage along back wall
    const stageMat = track(new THREE.MeshStandardMaterial({ color: '#a1622a', roughness: 0.7 }));
    const stage = new THREE.Mesh(track(new THREE.BoxGeometry(15.2, 0.3, 3.2)), stageMat);
    stage.position.set(0, 0.15, -10.3);
    stage.receiveShadow = true;
    root.add(stage);

    // Tall daylight windows on left wall with white mullions & sills
    const winMat = track(
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#7dd3fc',
        emissiveIntensity: 0.72,
        roughness: 0.15,
      })
    );
    lampLights.push(winMat);
    const mullionMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }));
    for (const wz of [-7.5, -2.5, 2.5]) {
      const outer = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 4.2, 3.6)), mullionMat);
      outer.position.set(-13.62, 5.2, wz);
      root.add(outer);
      const pane = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 3.7, 3.1)), winMat);
      pane.position.set(-13.58, 5.2, wz);
      root.add(pane);
      const vBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 3.8, 0.12)), mullionMat);
      vBar.position.set(-13.55, 5.2, wz);
      root.add(vBar);
      const hBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.12, 3.2)), mullionMat);
      hBar.position.set(-13.55, 5.2, wz);
      root.add(hBar);
    }

    // Classroom wooden door on right wall with glass transom & brass handle
    const doorWood = track(new THREE.MeshStandardMaterial({ color: '#8c5324', roughness: 0.6 }));
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 4.6, 2.2)), doorWood);
    door.position.set(13.62, 2.3, -8.2);
    root.add(door);
    const handle = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.11, 8, 8)),
      track(new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.85, roughness: 0.25 }))
    );
    handle.position.set(13.42, 2.1, -7.4);
    root.add(handle);

    // Teacher's wooden desk (front-left of stage) with stacked books & red apple
    const tDesk = new THREE.Mesh(track(new RoundedBoxGeometry(3.2, 1.15, 1.45, 1, 0.05)), deskWoodMat);
    tDesk.position.set(-4.6, 0.875, -9.8);
    tDesk.castShadow = true;
    tDesk.receiveShadow = true;
    root.add(tDesk);
    const bookGeo = track(new THREE.BoxGeometry(0.58, 0.12, 0.42));
    for (const [bi, col] of ['#dc2626', '#2563eb', '#16a34a'].entries()) {
      const b = new THREE.Mesh(
        bookGeo,
        track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 }))
      );
      b.position.set(-5.3, 1.52 + bi * 0.13, -9.8);
      b.rotation.y = bi * 0.15;
      root.add(b);
    }
    const apple = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.14, 10, 8)),
      track(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }))
    );
    apple.position.set(-3.7, 1.59, -9.6);
    root.add(apple);

    // Rows of realistic wooden student desks & molded blue school chairs (leaving central walkway open!)
    const metalLegMat = track(new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.58, roughness: 0.4 }));
    const blueChairMat = track(new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.42 }));
    const noteWhiteMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 }));
    const studentSkins = ['#f1c27d', '#c68642', '#8d5524', '#e0ac69'];
    const studentShirts = ['#9333ea', '#0284c7', '#eab308', '#ef4444', '#16a34a', '#ec4899'];
    const studentHairs = ['#3b2314', '#111827', '#78350f', '#451a03'];

    const deskCoords: Array<[number, number, boolean]> = [
      [-8.4, -5.8, true],
      [-5.6, -5.8, true],
      [5.6, -5.8, true],
      [8.4, -5.8, true],
      [-8.4, -2.1, false],
      [-5.6, -2.1, true],
      [5.6, -2.1, true],
      [8.4, -2.1, false],
      [-8.4, 1.6, false],
      [-5.6, 1.6, false],
      [5.6, 1.6, false],
      [8.4, 1.6, false],
    ];

    deskCoords.forEach(([dx, dz, withStudent], idx) => {
      const dg = new THREE.Group();
      dg.position.set(dx, 0, dz);

      // Wooden desk top
      const top = new THREE.Mesh(track(new RoundedBoxGeometry(2.15, 0.14, 1.05, 1, 0.03)), deskWoodMat);
      top.position.set(0, 1.28, 0);
      top.castShadow = true;
      top.receiveShadow = true;
      dg.add(top);

      // Steel desk legs
      const legGeo = track(new THREE.BoxGeometry(0.08, 1.22, 0.08));
      for (const [lx, lz] of [[-0.92, -0.4], [0.92, -0.4], [-0.92, 0.4], [0.92, 0.4]]) {
        const leg = new THREE.Mesh(legGeo, metalLegMat);
        leg.position.set(lx, 0.61, lz);
        dg.add(leg);
      }

      // Open white notebook on desk
      const nb = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.04, 0.48)), noteWhiteMat);
      nb.position.set(-0.2, 1.37, 0.02);
      nb.rotation.y = (idx % 3 - 1) * 0.08;
      dg.add(nb);

      // Blue molded school chair behind the desk
      const chair = new THREE.Group();
      chair.position.set(0, 0, 0.85);
      const seat = new THREE.Mesh(track(new RoundedBoxGeometry(0.95, 0.1, 0.85, 1, 0.03)), blueChairMat);
      seat.position.set(0, 0.82, 0);
      seat.castShadow = true;
      chair.add(seat);
      const back = new THREE.Mesh(track(new RoundedBoxGeometry(0.95, 0.78, 0.1, 1, 0.03)), blueChairMat);
      back.position.set(0, 1.26, 0.38);
      back.castShadow = true;
      chair.add(back);
      const cLegGeo = track(new THREE.BoxGeometry(0.06, 0.8, 0.06));
      for (const [lx, lz] of [[-0.38, -0.32], [0.38, -0.32], [-0.38, 0.32], [0.38, 0.32]]) {
        const cl = new THREE.Mesh(cLegGeo, metalLegMat);
        cl.position.set(lx, 0.4, lz);
        chair.add(cl);
      }
      dg.add(chair);

      // Stylized seated blocky student in the background (matching reference class atmosphere!)
      if (withStudent) {
        const sg = new THREE.Group();
        sg.position.set(0, 0.88, 0.82);
        const sSkin = track(
          new THREE.MeshPhysicalMaterial({ color: studentSkins[idx % studentSkins.length], roughness: 0.44, clearcoat: 0.2 })
        );
        const sShirt = track(new THREE.MeshStandardMaterial({ color: studentShirts[idx % studentShirts.length], roughness: 0.78 }));
        const sHair = track(new THREE.MeshStandardMaterial({ color: studentHairs[idx % studentHairs.length], roughness: 0.58 }));

        const torso = new THREE.Mesh(track(new RoundedBoxGeometry(0.68, 0.78, 0.42, 2, 0.05)), sShirt);
        torso.position.set(0, 0.42, 0);
        torso.castShadow = true;
        sg.add(torso);
        const head = new THREE.Mesh(track(new THREE.CylinderGeometry(0.27, 0.26, 0.52, 16)), sSkin);
        head.position.set(0, 1.08, 0);
        head.castShadow = true;
        sg.add(head);
        const hair = new THREE.Mesh(track(new THREE.SphereGeometry(0.295, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)), sHair);
        hair.position.set(0, 1.19, -0.02);
        sg.add(hair);
        dg.add(sg);
      }

      root.add(dg);
    });
  } else if (preset === 'salon') {
    // Warm modern apartment floor
    const floorMat = track(new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.42, metalness: 0.06 }));
    const floor = new THREE.Mesh(track(new THREE.BoxGeometry(36, 0.2, 34)), floorMat);
    floor.position.set(0, -0.1, -6);
    floor.receiveShadow = true;
    root.add(floor);

    // Accent rug
    const rugMat = track(new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.95 }));
    const rug = new THREE.Mesh(track(new RoundedBoxGeometry(9.6, 0.08, 6.2, 1, 0.02)), rugMat);
    rug.position.set(0, 0.04, -2.6);
    rug.receiveShadow = true;
    root.add(rug);

    // Walls
    const backWallMat = track(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.88 }));
    const accentWallMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82 }));
    const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(36, 12, 0.6)), backWallMat);
    backWall.position.set(0, 6, -11.5);
    backWall.receiveShadow = true;
    root.add(backWall);

    const tvPanel = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 6.2, 0.2)), accentWallMat);
    tvPanel.position.set(0, 3.6, -11.1);
    root.add(tvPanel);

    // Flat screen TV
    const tvScreenMat = track(
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.42, roughness: 0.12 })
    );
    lampLights.push(tvScreenMat);
    const tvScreen = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 3.5, 0.16)), tvScreenMat);
    tvScreen.position.set(0, 4.2, -10.92);
    root.add(tvScreen);

    // TV console
    const woodMat = track(new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.65 }));
    const consoleMesh = new THREE.Mesh(track(new RoundedBoxGeometry(7.6, 1.0, 1.3, 2, 0.06)), woodMat);
    consoleMesh.position.set(0, 0.5, -10.3);
    consoleMesh.castShadow = true;
    consoleMesh.receiveShadow = true;
    root.add(consoleMesh);

    // Large sofa on back-left
    const sofaMat = track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.82 }));
    const cushionMat = track(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.85 }));
    const sofaBase = new THREE.Mesh(track(new RoundedBoxGeometry(5.8, 0.9, 2.0, 2, 0.1)), sofaMat);
    sofaBase.position.set(-5.8, 0.45, -5.2);
    sofaBase.rotation.y = 0.25;
    sofaBase.castShadow = true;
    root.add(sofaBase);
    const sofaBack = new THREE.Mesh(track(new RoundedBoxGeometry(5.8, 1.35, 0.55, 2, 0.08)), sofaMat);
    sofaBack.position.set(-6.05, 1.35, -6.0);
    sofaBack.rotation.y = 0.25;
    sofaBack.castShadow = true;
    root.add(sofaBack);
    for (const cx of [-7.4, -4.6]) {
      const pil = new THREE.Mesh(track(new RoundedBoxGeometry(0.9, 0.75, 0.35, 2, 0.08)), cushionMat);
      pil.position.set(cx, 1.25, -5.5);
      pil.rotation.y = 0.25;
      root.add(pil);
    }

    // Coffee table on right
    const glassMat = track(new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', roughness: 0.1, transmission: 0.2, metalness: 0.15 }));
    const cTable = new THREE.Mesh(track(new RoundedBoxGeometry(3.2, 0.14, 1.8, 2, 0.04)), glassMat);
    cTable.position.set(5.4, 0.82, -4.6);
    cTable.castShadow = true;
    root.add(cTable);
    const legGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8));
    for (const [lx, lz] of [[4.2, -5.2], [6.6, -5.2], [4.2, -4.0], [6.6, -4.0]]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, 0.4, lz);
      root.add(leg);
    }

    // Potted indoor plants
    const potMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 }));
    const leafMat = track(new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 }));
    for (const px of [-9.2, 8.8]) {
      const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.48, 1.1, 12)), potMat);
      pot.position.set(px, 0.55, -9.2);
      pot.castShadow = true;
      root.add(pot);
      const bush = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.95, 1)), leafMat);
      bush.position.set(px, 1.9, -9.2);
      bush.castShadow = true;
      root.add(bush);
    }
  } else if (preset === 'concert') {
    // Dark asphalt ground
    const groundMat = track(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 }));
    const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(160, 160)), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    root.add(ground);

    // Elevated concert stage
    const stageMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.35 }));
    const stage = new THREE.Mesh(track(new THREE.BoxGeometry(18, 0.7, 9)), stageMat);
    stage.position.set(0, 0.35, -7.2);
    stage.receiveShadow = true;
    root.add(stage);

    // Glowing front edge strip
    const neonMat = track(
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 1.4, roughness: 0.2 })
    );
    lampLights.push(neonMat);
    const edgeStrip = new THREE.Mesh(track(new THREE.BoxGeometry(18, 0.14, 0.18)), neonMat);
    edgeStrip.position.set(0, 0.65, -2.65);
    root.add(edgeStrip);

    // LED backdrop screen
    const screenTex = track(createSignTexture('NEOBLOC LIVE', '#312e81', '#fde047', maxAnisotropy));
    const screenMat = track(
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissive: '#4f46e5',
        emissiveIntensity: 0.55,
        roughness: 0.25,
      })
    );
    lampLights.push(screenMat);
    const backdrop = new THREE.Mesh(track(new THREE.BoxGeometry(13.5, 6.2, 0.3)), screenMat);
    backdrop.position.set(0, 4.1, -11.4);
    root.add(backdrop);

    // Truss towers & spotlights
    const trussMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.8, roughness: 0.35 }));
    const topBar = new THREE.Mesh(track(new THREE.BoxGeometry(17.2, 0.55, 0.55)), trussMat);
    topBar.position.set(0, 8.2, -10.8);
    root.add(topBar);
    for (const tx of [-8.2, 8.2]) {
      const tower = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 8.6, 0.65)), trussMat);
      tower.position.set(tx, 4.3, -10.8);
      tower.castShadow = true;
      root.add(tower);
    }

    const spotColors = ['#ec4899', '#38bdf8', '#facc15', '#a855f7'];
    spotColors.forEach((col, i) => {
      const sMat = track(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.8 }));
      lampLights.push(sMat);
      const lamp = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.42, 0.6, 10)), sMat);
      lamp.position.set(-5.2 + i * 3.5, 7.7, -10.4);
      lamp.rotation.x = 0.55;
      root.add(lamp);
    });

    // Huge speaker stacks left & right
    const spkBodyMat = track(new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.72 }));
    const coneMat = track(new THREE.MeshStandardMaterial({ color: '#3f3f46', roughness: 0.45, metalness: 0.3 }));
    for (const sx of [-7.8, 7.8]) {
      const stack = new THREE.Mesh(track(new RoundedBoxGeometry(2.4, 4.6, 1.8, 1, 0.06)), spkBodyMat);
      stack.position.set(sx, 2.3, -5.2);
      stack.castShadow = true;
      root.add(stack);
      for (const cy of [1.4, 3.2]) {
        const cone = new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.68, 0.14, 16)), coneMat);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(sx, cy, -4.28);
        root.add(cone);
      }
    }
  } else {
    // 'foot' — Terrain de Football
    const grassMat = track(new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.9 }));
    const field = new THREE.Mesh(track(new THREE.PlaneGeometry(140, 140)), grassMat);
    field.rotation.x = -Math.PI / 2;
    field.position.y = -0.02;
    field.receiveShadow = true;
    root.add(field);

    // Alternating mowed stripes
    const stripeMat = track(new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.9 }));
    for (let i = -4; i <= 4; i += 2) {
      const st = new THREE.Mesh(track(new THREE.PlaneGeometry(32, 3.6)), stripeMat);
      st.rotation.x = -Math.PI / 2;
      st.position.set(0, -0.008, -10 + i * 3.6);
      st.receiveShadow = true;
      root.add(st);
    }

    // White pitch lines
    const lineMat = track(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
    const centerLine = new THREE.Mesh(track(new THREE.PlaneGeometry(28, 0.24)), lineMat);
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.set(0, 0.01, 0);
    root.add(centerLine);
    const centerCircle = new THREE.Mesh(track(new THREE.RingGeometry(3.4, 3.65, 36)), lineMat);
    centerCircle.rotation.x = -Math.PI / 2;
    centerCircle.position.set(0, 0.012, 0);
    root.add(centerCircle);

    // Back goal post & net
    const postMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.3 }));
    const crossbar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.12, 8.6, 10)), postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 3.1, -13.5);
    crossbar.castShadow = true;
    root.add(crossbar);
    for (const px of [-4.25, 4.25]) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.12, 3.15, 10)), postMat);
      post.position.set(px, 1.55, -13.5);
      post.castShadow = true;
      root.add(post);
    }
    const netMat = track(
      new THREE.MeshBasicMaterial({ color: '#e2e8f0', wireframe: true, transparent: true, opacity: 0.55 })
    );
    const net = new THREE.Mesh(track(new THREE.BoxGeometry(8.4, 3.05, 1.8)), netMat);
    net.position.set(0, 1.52, -14.4);
    root.add(net);

    // Stadium bleachers left & right
    const standMat = track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.78 }));
    const seatColors = ['#ef4444', '#facc15', '#3b82f6'];
    for (const side of [-1, 1]) {
      for (let tier = 0; tier < 3; tier++) {
        const bench = new THREE.Mesh(
          track(new THREE.BoxGeometry(2.2, 0.75 + tier * 0.7, 28)),
          tier === 0 ? standMat : track(new THREE.MeshStandardMaterial({ color: seatColors[tier], roughness: 0.7 }))
        );
        bench.position.set(side * (16 + tier * 2.2), (0.75 + tier * 0.7) / 2, -8);
        bench.receiveShadow = true;
        bench.castShadow = true;
        root.add(bench);
      }
    }

    // Stadium floodlights
    const poleMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.7, roughness: 0.4 }));
    const floodMat = track(new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.5 }));
    lampLights.push(floodMat);
    for (const [fx, fz] of [[-14, -22], [14, -22]]) {
      const p = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.36, 13, 8)), poleMat);
      p.position.set(fx, 6.5, fz);
      root.add(p);
      const head = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 1.2, 0.5)), floodMat);
      head.position.set(fx, 13.0, fz + 0.3);
      root.add(head);
    }
  }

  return {
    root,
    fountainJets,
    lampLights,
    palmCrowns,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Construit un groupe 3D à partir d'une liste de pièces personnalisées (Création Studio) */
export function buildCustomPartsGroup(
  parts: CustomAssetPart[],
  disposables: (THREE.Material | THREE.BufferGeometry)[],
  options?: { includeHidden?: boolean }
): { group: THREE.Group; radius: number; height: number; partNodes: Map<string, THREE.Group> } {
  const group = new THREE.Group();
  const partNodes = new Map<string, THREE.Group>();
  const track = <T extends THREE.Material | THREE.BufferGeometry>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const makeMaterial = (part: CustomAssetPart): THREE.Material => {
    switch (part.material) {
      case 'rubber':
        return track(
          new THREE.MeshStandardMaterial({
            color: part.color,
            roughness: 0.94,
            metalness: 0.03,
          })
        );
      case 'chrome':
        return track(
          new THREE.MeshPhysicalMaterial({
            color: part.color,
            roughness: 0.14,
            metalness: 0.92,
            clearcoat: 0.6,
            clearcoatRoughness: 0.12,
          })
        );
      case 'plastic':
        return track(
          new THREE.MeshPhysicalMaterial({
            color: part.color,
            roughness: 0.34,
            metalness: 0.05,
            clearcoat: 0.72,
            clearcoatRoughness: 0.18,
          })
        );
      case 'tinted_glass':
        return track(
          new THREE.MeshPhysicalMaterial({
            color: part.color,
            roughness: 0.08,
            metalness: 0.2,
            transparent: true,
            opacity: 0.76,
            clearcoat: 1.0,
            clearcoatRoughness: 0.06,
          })
        );
      case 'wood':
        return track(
          new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.85, metalness: 0.04 })
        );
      case 'metal':
        return track(
          new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.28, metalness: 0.76 })
        );
      case 'glass':
        return track(
          new THREE.MeshPhysicalMaterial({
            color: part.color,
            roughness: 0.1,
            metalness: 0.25,
            transparent: true,
            opacity: 0.62,
            clearcoat: 0.9,
            clearcoatRoughness: 0.08,
          })
        );
      case 'stone':
        return track(
          new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.92, metalness: 0.02 })
        );
      case 'emissive':
        return track(
          new THREE.MeshStandardMaterial({
            color: part.color,
            emissive: part.color,
            emissiveIntensity: 1.25,
            roughness: 0.3,
          })
        );
      case 'matte':
      default:
        return track(
          new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.56, metalness: 0.08 })
        );
    }
  };

  for (const part of parts) {
    if (part.visible === false && !options?.includeHidden) continue;

    const w = Math.max(0.05, part.w);
    const h = Math.max(0.05, part.h);
    const d = Math.max(0.05, part.d);
    const mat = makeMaterial(part);
    const isGlassLike = part.material === 'glass' || part.material === 'tinted_glass';

    const node = new THREE.Group();
    node.name = part.label;
    node.userData.partId = part.id;
    node.userData.locked = Boolean(part.locked);
    node.visible = part.visible !== false;

    const addChildMesh = (geo: THREE.BufferGeometry, meshMat: THREE.Material = mat) => {
      const m = new THREE.Mesh(geo, meshMat);
      m.castShadow = !isGlassLike;
      m.receiveShadow = true;
      m.userData.partId = part.id;
      node.add(m);
      return m;
    };

    switch (part.shape) {
      case 'tire': {
        // Sculpted radial tire oriented along local Y axis (so rotZ = PI/2 sits upright on X axle)
        const outerR = Math.max(w, d) / 2;
        const innerR = outerR * 0.56;
        const halfW = h / 2;
        const profile: THREE.Vector2[] = [
          new THREE.Vector2(innerR, -halfW * 0.78),
          new THREE.Vector2(outerR * 0.78, -halfW * 0.98),
          new THREE.Vector2(outerR * 0.94, -halfW * 0.92),
          new THREE.Vector2(outerR * 0.98, -halfW * 0.55),
          new THREE.Vector2(outerR * 0.98, halfW * 0.55),
          new THREE.Vector2(outerR * 0.94, halfW * 0.92),
          new THREE.Vector2(outerR * 0.78, halfW * 0.98),
          new THREE.Vector2(innerR, halfW * 0.78),
          new THREE.Vector2(innerR, -halfW * 0.78),
        ];
        const tireGeo = track(new THREE.LatheGeometry(profile, 28));
        addChildMesh(tireGeo);

        // Tread lugs around the tire circumference
        const lugCount = Math.max(6, Math.min(28, Math.round(part.detail ?? 14)));
        const lugW = Math.max(0.04, (2 * Math.PI * outerR) / lugCount * 0.44);
        const lugH = Math.max(0.025, outerR * 0.07);
        const lugD = Math.max(0.06, h * 0.44);
        const lugGeo = track(new THREE.BoxGeometry(lugW, lugH, lugD));
        const treadMat = track(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(part.color).multiplyScalar(0.84),
            roughness: 0.98,
            metalness: 0.02,
          })
        );
        for (let i = 0; i < lugCount; i++) {
          const a = (i / lugCount) * Math.PI * 2;
          for (const side of [-1, 1]) {
            const lug = addChildMesh(lugGeo, treadMat);
            const stagger = side > 0 ? Math.PI / lugCount : 0;
            const ang = a + stagger;
            lug.position.set(
              Math.cos(ang) * (outerR * 0.985),
              side * halfW * 0.24,
              Math.sin(ang) * (outerR * 0.985)
            );
            lug.rotation.order = 'YXZ';
            lug.rotation.y = -ang + Math.PI / 2;
            lug.rotation.x = Math.PI / 2;
            lug.rotation.z = side * 0.16;
          }
        }
        break;
      }
      case 'rim': {
        // Chrome wheel rim with barrel ring, center hub disk, and radial spokes
        const rimR = Math.max(w, d) / 2;
        const barrelTube = Math.max(0.03, rimR * 0.11);
        const barrelGeo = track(new THREE.TorusGeometry(rimR - barrelTube * 0.5, barrelTube, 10, 28));
        const barrelTop = addChildMesh(barrelGeo);
        barrelTop.rotation.x = Math.PI / 2;
        barrelTop.position.y = h * 0.34;
        const barrelBot = addChildMesh(barrelGeo);
        barrelBot.rotation.x = Math.PI / 2;
        barrelBot.position.y = -h * 0.34;

        const innerCylGeo = track(
          new THREE.CylinderGeometry(rimR * 0.88, rimR * 0.88, h * 0.72, 24, 1, true)
        );
        const innerMat = track(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(part.color).multiplyScalar(0.55),
            roughness: 0.4,
            metalness: 0.8,
            side: THREE.DoubleSide,
          })
        );
        addChildMesh(innerCylGeo, innerMat);

        // Brake backing disc inside
        const discGeo = track(new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, h * 0.14, 20));
        const discMat = track(
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.7 })
        );
        addChildMesh(discGeo, discMat);

        const spokes = Math.max(3, Math.min(14, Math.round(part.detail ?? 5)));
        const spokeGeo = track(
          new RoundedBoxGeometry(rimR * 1.72, Math.max(0.035, h * 0.2), Math.max(0.05, rimR * 0.18), 1, 0.015)
        );
        for (let i = 0; i < spokes; i++) {
          const spoke = addChildMesh(spokeGeo);
          const ang = (i / spokes) * Math.PI * 2;
          spoke.position.y = h * 0.26;
          spoke.rotation.y = ang;
          spoke.scale.x = 0.5;
          spoke.position.x = Math.cos(-ang) * (rimR * 0.44);
          spoke.position.z = Math.sin(-ang) * (rimR * 0.44);
        }
        // Center cap ring
        const capGeo = track(new THREE.CylinderGeometry(rimR * 0.26, rimR * 0.28, h * 0.44, 14));
        const cap = addChildMesh(capGeo);
        cap.position.y = h * 0.2;
        break;
      }
      case 'axle': {
        const radius = Math.max(0.03, Math.min(w, d) / 2);
        const shaftGeo = track(new THREE.CylinderGeometry(radius, radius, h, 14));
        addChildMesh(shaftGeo);
        const collarGeo = track(new THREE.CylinderGeometry(radius * 1.55, radius * 1.55, Math.min(0.08, h * 0.08), 14));
        const c1 = addChildMesh(collarGeo);
        c1.position.y = h * 0.44;
        const c2 = addChildMesh(collarGeo);
        c2.position.y = -h * 0.44;
        break;
      }
      case 'fender': {
        const outerR = w / 2;
        const innerR = outerR * 0.72;
        const shape = new THREE.Shape();
        shape.absarc(0, 0, outerR, 0, Math.PI, false);
        shape.absarc(0, 0, innerR, Math.PI, 0, true);
        shape.closePath();
        const geo = track(
          new THREE.ExtrudeGeometry(shape, {
            depth: d,
            bevelEnabled: true,
            bevelSegments: 2,
            bevelSize: Math.min(0.03, d * 0.08),
            bevelThickness: Math.min(0.03, d * 0.08),
          })
        );
        geo.translate(0, 0, -d / 2);
        const m = addChildMesh(geo);
        m.scale.set(1, Math.max(0.35, h / Math.max(0.2, outerR)), 1);
        break;
      }
      case 'wedge': {
        const shape = new THREE.Shape();
        shape.moveTo(-d / 2, -h / 2);
        shape.lineTo(d / 2, -h / 2);
        shape.lineTo(-d / 2, h / 2);
        shape.closePath();
        const geo = track(
          new THREE.ExtrudeGeometry(shape, {
            depth: w,
            bevelEnabled: true,
            bevelSegments: 1,
            bevelSize: Math.min(0.025, Math.min(w, h, d) * 0.08),
            bevelThickness: Math.min(0.025, Math.min(w, h, d) * 0.08),
          })
        );
        geo.translate(0, 0, -w / 2);
        geo.rotateY(-Math.PI / 2);
        addChildMesh(geo);
        break;
      }
      case 'dome': {
        const r = Math.max(w, d) / 2;
        const domeGeo = track(new THREE.SphereGeometry(r, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2));
        const domeMesh = addChildMesh(domeGeo);
        domeMesh.scale.set(w / (r * 2), h / r, d / (r * 2));
        domeMesh.position.y = -h * 0.5;
        break;
      }
      case 'window_panel': {
        const frameThick = Math.max(0.04, Math.min(w, h) * 0.08);
        const frameMat = track(
          new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45, metalness: 0.1 })
        );
        const top = addChildMesh(track(new THREE.BoxGeometry(w, frameThick, d)), frameMat);
        top.position.y = h / 2 - frameThick / 2;
        const bot = addChildMesh(track(new THREE.BoxGeometry(w, frameThick, d * 1.15)), frameMat);
        bot.position.y = -h / 2 + frameThick / 2;
        const left = addChildMesh(track(new THREE.BoxGeometry(frameThick, h, d)), frameMat);
        left.position.x = -w / 2 + frameThick / 2;
        const right = addChildMesh(track(new THREE.BoxGeometry(frameThick, h, d)), frameMat);
        right.position.x = w / 2 - frameThick / 2;
        const mullionV = addChildMesh(track(new THREE.BoxGeometry(frameThick * 0.6, h, d * 0.7)), frameMat);
        mullionV.castShadow = false;
        const mullionH = addChildMesh(track(new THREE.BoxGeometry(w, frameThick * 0.6, d * 0.7)), frameMat);
        mullionH.castShadow = false;
        const pane = addChildMesh(
          track(new THREE.BoxGeometry(Math.max(0.05, w - frameThick * 1.4), Math.max(0.05, h - frameThick * 1.4), Math.max(0.02, d * 0.35)))
        );
        pane.castShadow = false;
        break;
      }
      case 'door_panel': {
        const frameMat = track(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(part.color).multiplyScalar(0.75),
            roughness: 0.7,
            metalness: 0.08,
          })
        );
        const leaf = addChildMesh(track(new RoundedBoxGeometry(w, h, d, 1, 0.02)));
        leaf.castShadow = true;
        const trimT = Math.max(0.04, w * 0.08);
        const top = addChildMesh(track(new THREE.BoxGeometry(w + trimT, trimT, d * 1.25)), frameMat);
        top.position.y = h / 2;
        const left = addChildMesh(track(new THREE.BoxGeometry(trimT, h, d * 1.2)), frameMat);
        left.position.x = -w / 2;
        const right = addChildMesh(track(new THREE.BoxGeometry(trimT, h, d * 1.2)), frameMat);
        right.position.x = w / 2;
        const handleMat = track(
          new THREE.MeshPhysicalMaterial({ color: '#fbbf24', roughness: 0.2, metalness: 0.9 })
        );
        const handle = addChildMesh(track(new THREE.SphereGeometry(Math.max(0.045, w * 0.065), 10, 8)), handleMat);
        handle.position.set(w * 0.32, -h * 0.04, d * 0.62);
        break;
      }
      case 'cylinder': {
        const isLegacyWheel =
          part.rotX === undefined && part.rotZ === undefined && /roue/i.test(part.label);
        const geo = track(new THREE.CylinderGeometry(w / 2, w / 2, h, 20));
        const m = addChildMesh(geo);
        if (isLegacyWheel) {
          m.rotation.z = Math.PI / 2;
        }
        break;
      }
      case 'cone': {
        const geo = track(new THREE.ConeGeometry(Math.max(w, d) / 2, h, 18));
        addChildMesh(geo);
        break;
      }
      case 'sphere': {
        const geo = track(new THREE.SphereGeometry(w / 2, 20, 14));
        const m = addChildMesh(geo);
        m.scale.set(1, h / w, d / w);
        break;
      }
      case 'roof_gable': {
        const shape = new THREE.Shape();
        shape.moveTo(-w / 2, 0);
        shape.lineTo(w / 2, 0);
        shape.lineTo(0, h);
        shape.closePath();
        const geo = track(new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }));
        geo.translate(0, 0, -d / 2);
        addChildMesh(geo);
        break;
      }
      case 'arch': {
        const radius = w / 2;
        const tube = Math.min(d, h) * 0.28;
        const geo = track(
          new THREE.TorusGeometry(Math.max(0.2, radius - tube), Math.max(0.08, tube), 12, 24, Math.PI)
        );
        const m = addChildMesh(geo);
        m.scale.set(1, Math.max(0.35, h / Math.max(0.2, radius)), 1);
        break;
      }
      case 'box':
      default: {
        const bevel = Math.min(0.06, Math.min(w, h, d) * 0.14);
        const geo = track(new RoundedBoxGeometry(w, h, d, 1, bevel));
        addChildMesh(geo);
        break;
      }
    }

    node.position.set(part.x, part.y, part.z);
    node.rotation.order = 'YXZ';
    node.rotation.set(part.rotX ?? 0, part.rotY ?? 0, part.rotZ ?? 0);
    group.add(node);
    partNodes.set(part.id, node);
  }

  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
  } else {
    size.set(1.5, 1.5, 1.5);
  }
  const radius = Math.max(0.8, Math.hypot(size.x, size.z) * 0.55);
  const height = Math.max(1.0, size.y);
  return { group, radius, height, partNodes };
}

/** Crée un modèle 3D plaçable et déplaçable par l'utilisateur (Modélisation de scène) */
export function createSceneObjectRig(obj: SceneObject): SceneObjectRig {
  const root = new THREE.Group();
  root.position.set(obj.x, obj.y, obj.z);
  root.rotation.y = obj.rotationY;
  root.scale.setScalar(obj.scale);

  const disposables: (THREE.Material | THREE.BufferGeometry)[] = [];
  const track = <T extends THREE.Material | THREE.BufferGeometry>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const colorMat = track(new THREE.MeshStandardMaterial({ color: obj.color, roughness: 0.48, metalness: 0.12 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 }));
  const woodMat = track(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.86 }));
  const whiteMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }));
  const glassMat = track(new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.15, metalness: 0.5 }));
  const metalMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.4, metalness: 0.7 }));

  let hitRadius = 1.2;
  let hitHeight = 2.0;

  switch (obj.type) {
    case 'car_red':
    case 'car_yellow': {
      hitRadius = 2.0;
      hitHeight = 1.7;
      const body = new THREE.Mesh(track(new RoundedBoxGeometry(2.1, 0.78, 4.1, 2, 0.14)), colorMat);
      body.position.y = 0.68;
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);
      const cabin = new THREE.Mesh(track(new RoundedBoxGeometry(1.85, 0.68, 2.2, 2, 0.12)), colorMat);
      cabin.position.set(0, 1.32, -0.2);
      cabin.castShadow = true;
      root.add(cabin);
      const wind = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.52, 2.24)), glassMat);
      wind.position.set(0, 1.3, -0.2);
      root.add(wind);
      const wheelGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12));
      for (const [wx, wz] of [[-1.02, 1.25], [1.02, 1.25], [-1.02, -1.25], [1.02, -1.25]]) {
        const w = new THREE.Mesh(wheelGeo, darkMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.36, wz);
        w.castShadow = true;
        root.add(w);
      }
      if (obj.type === 'car_yellow') {
        const sign = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 0.26, 0.36)), whiteMat);
        sign.position.set(0, 1.78, 0);
        root.add(sign);
      }
      break;
    }
    case 'house': {
      hitRadius = 2.8;
      hitHeight = 4.2;
      const base = new THREE.Mesh(track(new RoundedBoxGeometry(4.6, 3.2, 4.0, 1, 0.06)), colorMat);
      base.position.y = 1.6;
      base.castShadow = true;
      base.receiveShadow = true;
      root.add(base);
      const roof = new THREE.Mesh(
        track(new THREE.ConeGeometry(3.6, 1.8, 4)),
        track(new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.78 }))
      );
      roof.position.y = 4.05;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      root.add(roof);
      const door = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 1.7, 0.14)), woodMat);
      door.position.set(0, 0.85, 2.02);
      root.add(door);
      for (const wx of [-1.45, 1.45]) {
        const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 0.85, 0.14)), glassMat);
        win.position.set(wx, 1.9, 2.02);
        root.add(win);
      }
      break;
    }
    case 'kiosk': {
      hitRadius = 2.0;
      hitHeight = 3.0;
      const base = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 1.15, 2.2)), colorMat);
      base.position.y = 0.575;
      base.castShadow = true;
      root.add(base);
      const postGeo = track(new THREE.BoxGeometry(0.14, 1.8, 0.14));
      for (const [px, pz] of [[-1.45, 0.95], [1.45, 0.95], [-1.45, -0.95], [1.45, -0.95]]) {
        const p = new THREE.Mesh(postGeo, woodMat);
        p.position.set(px, 2.0, pz);
        root.add(p);
      }
      const roof = new THREE.Mesh(track(new THREE.BoxGeometry(3.7, 0.25, 2.7)), whiteMat);
      roof.position.y = 2.95;
      roof.rotation.x = 0.08;
      roof.castShadow = true;
      root.add(roof);
      break;
    }
    case 'tree': {
      hitRadius = 1.5;
      hitHeight = 4.6;
      const nTex = ensurePropNatureTextures();
      const barkMat = track(
        new THREE.MeshStandardMaterial({
          map: nTex.bark,
          bumpMap: nTex.barkBump,
          bumpScale: 0.045,
          roughness: 0.94,
        })
      );
      const canopyMat = track(
        new THREE.MeshStandardMaterial({
          map: nTex.leafCanopy,
          color: colorMat.color.clone().lerp(new THREE.Color('#ffffff'), 0.4),
          roughness: 0.86,
        })
      );
      const highlightMat = track(
        new THREE.MeshStandardMaterial({
          map: nTex.leafCanopy,
          color: colorMat.color.clone().lerp(new THREE.Color('#ecfccb'), 0.55),
          roughness: 0.82,
        })
      );
      const tree = buildRealisticShadeTree(barkMat, canopyMat, highlightMat, 1.0, obj.id.length * 1.37);
      tree.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          track(child.geometry);
        }
      });
      root.add(tree);
      break;
    }
    case 'palm': {
      hitRadius = 1.6;
      hitHeight = 5.4;
      const nTex = ensurePropNatureTextures();
      const pBarkMat = track(
        new THREE.MeshStandardMaterial({
          map: nTex.palmBark,
          bumpMap: nTex.barkBump,
          bumpScale: 0.05,
          roughness: 0.92,
        })
      );
      const pFrondMat = track(
        new THREE.MeshStandardMaterial({
          map: nTex.palmFrond,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          roughness: 0.74,
        })
      );
      const palm = buildRealisticPalmTree(pBarkMat, pFrondMat, 4.8, obj.id.length * 1.13);
      palm.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          track(child.geometry);
          if (child.material !== pBarkMat && child.material !== pFrondMat && !Array.isArray(child.material)) {
            track(child.material);
          }
        }
      });
      root.add(palm);
      break;
    }
    case 'bench': {
      hitRadius = 1.4;
      hitHeight = 1.2;
      const seat = new THREE.Mesh(track(new RoundedBoxGeometry(2.4, 0.16, 0.65, 1, 0.03)), colorMat);
      seat.position.y = 0.62;
      seat.castShadow = true;
      root.add(seat);
      const back = new THREE.Mesh(track(new RoundedBoxGeometry(2.4, 0.55, 0.14, 1, 0.03)), colorMat);
      back.position.set(0, 1.05, -0.28);
      back.castShadow = true;
      root.add(back);
      for (const lx of [-1.0, 1.0]) {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.62, 0.58)), darkMat);
        leg.position.set(lx, 0.31, 0);
        root.add(leg);
      }
      break;
    }
    case 'table': {
      hitRadius = 1.3;
      hitHeight = 1.1;
      const top = new THREE.Mesh(track(new RoundedBoxGeometry(2.2, 0.14, 1.3, 1, 0.03)), colorMat);
      top.position.y = 0.95;
      top.castShadow = true;
      top.receiveShadow = true;
      root.add(top);
      const legGeo = track(new THREE.BoxGeometry(0.12, 0.95, 0.12));
      for (const [lx, lz] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]]) {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(lx, 0.475, lz);
        root.add(leg);
      }
      break;
    }
    case 'chair': {
      hitRadius = 0.7;
      hitHeight = 1.25;
      const seat = new THREE.Mesh(track(new RoundedBoxGeometry(0.76, 0.12, 0.76, 1, 0.02)), colorMat);
      seat.position.y = 0.56;
      seat.castShadow = true;
      root.add(seat);
      const back = new THREE.Mesh(track(new RoundedBoxGeometry(0.76, 0.68, 0.1, 1, 0.02)), colorMat);
      back.position.set(0, 0.94, -0.33);
      back.castShadow = true;
      root.add(back);
      const legGeo = track(new THREE.BoxGeometry(0.08, 0.56, 0.08));
      for (const [lx, lz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(lx, 0.28, lz);
        root.add(leg);
      }
      break;
    }
    case 'streetlamp': {
      hitRadius = 0.8;
      hitHeight = 4.6;
      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.14, 4.4, 8)), colorMat);
      pole.position.y = 2.2;
      pole.castShadow = true;
      root.add(pole);
      const bulb = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.32, 12, 10)),
        track(new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 1.4 }))
      );
      bulb.position.y = 4.5;
      root.add(bulb);
      break;
    }
    case 'speaker': {
      hitRadius = 0.95;
      hitHeight = 2.4;
      const box = new THREE.Mesh(track(new RoundedBoxGeometry(1.15, 2.2, 0.95, 1, 0.05)), colorMat);
      box.position.y = 1.1;
      box.castShadow = true;
      root.add(box);
      for (const cy of [0.68, 1.55]) {
        const cone = new THREE.Mesh(track(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 14)), metalMat);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(0, cy, 0.48);
        root.add(cone);
      }
      break;
    }
    case 'ball': {
      hitRadius = 0.55;
      hitHeight = 0.8;
      const sphere = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.36, 1)), colorMat);
      sphere.position.y = 0.36;
      sphere.castShadow = true;
      root.add(sphere);
      break;
    }
    case 'fountain_mini': {
      hitRadius = 1.6;
      hitHeight = 2.0;
      const basin = new THREE.Mesh(track(new THREE.CylinderGeometry(1.4, 1.5, 0.45, 20)), whiteMat);
      basin.position.y = 0.225;
      basin.castShadow = true;
      root.add(basin);
      const water = new THREE.Mesh(track(new THREE.CylinderGeometry(1.22, 1.22, 0.12, 20)), colorMat);
      water.position.y = 0.46;
      root.add(water);
      const jet = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 1.15, 10)), glassMat);
      jet.position.y = 1.02;
      root.add(jet);
      break;
    }
    case 'custom_asset': {
      if (obj.sculptRecipe && obj.sculptRecipe.primitives?.length > 0) {
        const sr = obj.sculptRecipe;
        const sculpted = buildSculptedMeshFromRecipe(sr as unknown as SculptRecipe, {
          resolution: sr.resolution ?? 'balanced',
          materialPreset: sr.materialPreset ?? 'greyClay',
          color: obj.color || undefined,
          smoothIterations: sr.smoothIterations ?? 4,
          targetHeight: sr.targetHeight ?? 1.8,
          groundToZero: true,
          extraStrokes: sr.extraStrokes,
        });
        disposables.push(sculpted.mesh.geometry);
        if (Array.isArray(sculpted.mesh.material)) {
          disposables.push(...sculpted.mesh.material);
        } else {
          disposables.push(sculpted.mesh.material);
        }
        sculpted.mesh.geometry.computeBoundingBox();
        const sb = sculpted.mesh.geometry.boundingBox;
        if (sb) {
          const sx = Math.max(0.4, (sb.max.x - sb.min.x) * 0.55);
          const sz = Math.max(0.4, (sb.max.z - sb.min.z) * 0.55);
          hitRadius = Math.max(0.55, Math.hypot(sx, sz));
          hitHeight = Math.max(0.7, sb.max.y - sb.min.y);
        }
        root.add(sculpted.mesh);
        break;
      }
      const built = buildCustomPartsGroup(obj.customParts || [], disposables);
      hitRadius = built.radius;
      hitHeight = built.height;
      root.add(built.group);
      break;
    }
    case 'crate':
    default: {
      hitRadius = 0.9;
      hitHeight = 1.2;
      const box = new THREE.Mesh(track(new RoundedBoxGeometry(1.15, 1.15, 1.15, 1, 0.04)), colorMat);
      box.position.y = 0.575;
      box.castShadow = true;
      box.receiveShadow = true;
      root.add(box);
      break;
    }
  }

  // Selection ring (hidden in Render mode and during export)
  const ring = new THREE.Mesh(
    track(new THREE.RingGeometry(hitRadius * 0.85, hitRadius * 1.02, 28)),
    track(new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, transparent: true, opacity: 0.85 }))
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.visible = false;
  root.add(ring);

  // Invisible raycast hitbox on layer 1
  const hitbox = new THREE.Mesh(
    track(new THREE.CylinderGeometry(hitRadius * 0.85, hitRadius * 0.85, hitHeight, 10)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  hitbox.position.y = hitHeight / 2;
  hitbox.layers.set(1);
  hitbox.userData.pickType = 'sceneObject';
  hitbox.userData.objectId = obj.id;
  root.add(hitbox);

  return {
    id: obj.id,
    data: obj,
    root,
    colorMat,
    hitbox,
    ring,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
