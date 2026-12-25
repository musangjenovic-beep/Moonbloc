import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw, RotateCw } from 'lucide-react';
import { createCharacterRig } from '../three/models';
import { buildCustomPartsGroup } from '../three/sceneBuilder';
import type { CharacterConfig, CustomAssetPart } from '../types/studio';

interface CreationPreview3DProps {
  mode: 'character' | 'asset';
  characterConfig?: CharacterConfig;
  assetParts?: CustomAssetPart[];
}

export function CreationPreview3D({
  mode,
  characterConfig,
  assetParts,
}: CreationPreview3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);

  const stateRef = useRef({
    yaw: 0.45,
    pitch: 0.25,
    distance: mode === 'character' ? 4.8 : 8.2,
    autoRotate: true,
    dragging: false,
    lastX: 0,
    lastY: 0,
    targetY: mode === 'character' ? 1.15 : 1.7,
  });

  stateRef.current.autoRotate = autoRotate;

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    holder: THREE.Group;
    maxAniso: number;
    disposables: (THREE.Material | THREE.BufferGeometry | THREE.Texture)[];
  } | null>(null);

  // Initialize Three.js renderer once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setSize(container.clientWidth || 320, container.clientHeight || 320);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      120
    );

    const hemi = new THREE.HemisphereLight('#dbeafe', '#1e293b', 1.15);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff7ed', 1.65);
    sun.position.set(6, 10, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 32;
    const d = 8;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    scene.add(sun);

    const rim = new THREE.DirectionalLight('#38bdf8', 0.65);
    rim.position.set(-6, 4, -6);
    scene.add(rim);

    // Subtle studio floor + grid
    const floorGeo = new THREE.CircleGeometry(9, 40);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.92,
      metalness: 0.08,
      transparent: true,
      opacity: 0.72,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(16, 16, '#f59e0b', '#334155');
    grid.position.y = 0.01;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const gm of gridMats) {
      gm.transparent = true;
      gm.opacity = 0.35;
    }
    scene.add(grid);

    const holder = new THREE.Group();
    scene.add(holder);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    sceneRef.current = { scene, camera, holder, maxAniso, disposables: [] };

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(100, container.clientWidth);
      const h = Math.max(100, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      if (s.autoRotate && !s.dragging) {
        s.yaw += dt * 0.45;
      }

      const cosP = Math.cos(s.pitch);
      camera.position.set(
        Math.sin(s.yaw) * cosP * s.distance,
        s.targetY + Math.sin(s.pitch) * s.distance,
        Math.cos(s.yaw) * cosP * s.distance
      );
      camera.lookAt(0, s.targetY, 0);
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      const current = sceneRef.current;
      if (current) {
        current.disposables.forEach((item) => item.dispose());
        current.disposables = [];
      }
      floorGeo.dispose();
      floorMat.dispose();
      grid.geometry.dispose();
      gridMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  // Rebuild preview object when mode/config/parts change
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    // Clear previous meshes & dispose tracked resources
    while (ctx.holder.children.length > 0) {
      ctx.holder.remove(ctx.holder.children[0]);
    }
    ctx.disposables.forEach((item) => item.dispose());
    ctx.disposables = [];

    if (mode === 'character' && characterConfig) {
      const rig = createCharacterRig(characterConfig, ctx.maxAniso, 0);
      rig.root.position.set(0, 0, 0);
      rig.root.rotation.y = 0;
      rig.selectionRing.visible = false;
      ctx.holder.add(rig.root);

      // Track textures & geometries/materials for disposal
      rig.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) ctx.disposables.push(mesh.geometry);
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => ctx.disposables.push(m));
        }
      });
      Object.values(rig.faceTextures).forEach((pair) => {
        if (pair) {
          ctx.disposables.push(pair.open, pair.blink);
        }
      });

      const scale = Math.max(0.65, characterConfig.scale || 1);
      stateRef.current.targetY = 1.25 * scale;
      stateRef.current.distance = 4.9 * scale;
    } else if (mode === 'asset' && assetParts) {
      const assetDisposables: (THREE.Material | THREE.BufferGeometry)[] = [];
      const { group, radius, height } = buildCustomPartsGroup(assetParts, assetDisposables);
      ctx.disposables.push(...assetDisposables);
      ctx.holder.add(group);
      stateRef.current.targetY = Math.max(0.7, height * 0.48);
      stateRef.current.distance = Math.max(4.8, Math.max(radius * 2.5, height * 1.85));
    }
  }, [mode, characterConfig, assetParts]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    stateRef.current.dragging = true;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stateRef.current.dragging) return;
    const dx = e.clientX - stateRef.current.lastX;
    const dy = e.clientY - stateRef.current.lastY;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
    stateRef.current.yaw -= dx * 0.01;
    stateRef.current.pitch = Math.max(0.05, Math.min(1.15, stateRef.current.pitch + dy * 0.008));
  };

  const handlePointerUp = () => {
    stateRef.current.dragging = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.stopPropagation();
    stateRef.current.distance = Math.max(
      2.6,
      Math.min(20, stateRef.current.distance + e.deltaY * 0.006)
    );
  };

  const handleResetView = () => {
    stateRef.current.yaw = 0.45;
    stateRef.current.pitch = 0.25;
  };

  return (
    <div className="relative h-full min-h-[300px] w-full overflow-hidden rounded-xl border border-white/15 bg-gradient-to-b from-[#13213c] via-[#0d1629] to-[#080d17] select-none">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
      />
      <div className="pointer-events-none absolute top-3 left-3 rounded-md bg-black/50 px-2 py-1 text-[10px] font-medium text-white/75 backdrop-blur-sm">
        Glissez pour tourner · Molette pour zoomer
      </div>
      <div className="absolute top-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          title={autoRotate ? 'Arrêter la rotation auto' : 'Activer la rotation auto'}
          className={`flex h-7 w-7 items-center justify-center rounded-md border text-white transition-colors cursor-pointer ${
            autoRotate
              ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
              : 'border-white/15 bg-black/45 text-white/70 hover:text-white'
          }`}
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          title="Réinitialiser l’angle"
          className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/45 text-white/70 hover:text-white cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
