import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCcw, RotateCw } from 'lucide-react';
import { type CharacterRig, createCharacterRig, disposeCharacterRig } from '../three/models';
import { buildCustomPartsGroup } from '../three/sceneBuilder';
import type { CharacterConfig, CustomAssetPart } from '../types/studio';

export type GizmoMode = 'translate' | 'rotate' | 'scale';
export type GizmoSpace = 'local' | 'world';
export type CameraViewPreset = 'persp' | 'front' | 'side' | 'top';

export interface CreationPreview3DHandle {
  captureThumbnail: () => string | undefined;
  focusView: (preset: CameraViewPreset) => void;
}

interface CreationPreview3DProps {
  mode: 'character' | 'asset';
  characterConfig?: CharacterConfig;
  assetParts?: CustomAssetPart[];
  selectedPartId?: string | null;
  gizmoMode?: GizmoMode;
  gizmoSpace?: GizmoSpace;
  snapStep?: number;
  showGrid?: boolean;
  onSelectPart?: (id: string | null) => void;
  onPartTransformChange?: (id: string, patch: Partial<CustomAssetPart>, commit: boolean) => void;
}

function buildGeometrySignature(parts: CustomAssetPart[] | undefined): string {
  if (!parts) return '';
  return parts
    .map(
      (p) =>
        `${p.id}:${p.shape}:${p.material}:${p.color}:${p.w.toFixed(3)}:${p.h.toFixed(3)}:${p.d.toFixed(3)}:${p.detail ?? ''}:${p.visible !== false ? 1 : 0}:${p.locked ? 1 : 0}`
    )
    .join('|');
}

function getCameraGoal(
  preset: CameraViewPreset,
  distance: number,
  targetY: number
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const target = new THREE.Vector3(0, targetY, 0);
  switch (preset) {
    case 'front':
      return { pos: new THREE.Vector3(0, targetY, distance), target };
    case 'side':
      return { pos: new THREE.Vector3(distance, targetY, 0), target };
    case 'top':
      return { pos: new THREE.Vector3(0, targetY + distance * 1.12, 0.08), target };
    case 'persp':
    default:
      return {
        pos: new THREE.Vector3(distance * 0.62, targetY + distance * 0.42, distance * 0.72),
        target,
      };
  }
}

export const CreationPreview3D = forwardRef<CreationPreview3DHandle, CreationPreview3DProps>(
  function CreationPreview3D(
    {
      mode,
      characterConfig,
      assetParts,
      selectedPartId = null,
      gizmoMode = 'translate',
      gizmoSpace = 'world',
      snapStep = 0.1,
      showGrid = true,
      onSelectPart,
      onPartTransformChange,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [autoRotate, setAutoRotate] = useState(mode === 'character');
    const [contextLost, setContextLost] = useState(false);

    // Keep latest callbacks/props in refs for event listeners
    const propsRef = useRef({
      mode,
      assetParts,
      selectedPartId,
      gizmoMode,
      gizmoSpace,
      snapStep,
      autoRotate,
      onSelectPart,
      onPartTransformChange,
    });
    propsRef.current = {
      mode,
      assetParts,
      selectedPartId,
      gizmoMode,
      gizmoSpace,
      snapStep,
      autoRotate,
      onSelectPart,
      onPartTransformChange,
    };

    const geoSig = mode === 'asset' ? buildGeometrySignature(assetParts) : '';
    const lastGeoSigRef = useRef<string>('');
    const isGizmoDraggingRef = useRef(false);

    const ctxRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      orbit: OrbitControls;
      transform: TransformControls;
      transformHelper: THREE.Object3D;
      holder: THREE.Group;
      grid: THREE.GridHelper;
      axes: THREE.AxesHelper;
      floor: THREE.Mesh;
      boxHelper: THREE.BoxHelper;
      partNodes: Map<string, THREE.Group>;
      activeRig: CharacterRig | null;
      disposables: (THREE.Material | THREE.BufferGeometry | THREE.Texture)[];
      maxAniso: number;
      targetY: number;
      baseDistance: number;
      camGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
      lastScaleBaseline: { w: number; h: number; d: number; sx: number; sy: number; sz: number } | null;
    } | null>(null);

    // Toggle autoRotate off automatically when switching into Blender asset modeling mode
    useEffect(() => {
      setAutoRotate(mode === 'character');
    }, [mode]);

    useImperativeHandle(ref, () => ({
      focusView(preset: CameraViewPreset) {
        const ctx = ctxRef.current;
        if (!ctx) return;
        ctx.camGoal = getCameraGoal(preset, ctx.baseDistance, ctx.targetY);
        setAutoRotate(false);
      },
      captureThumbnail() {
        const ctx = ctxRef.current;
        if (!ctx) return undefined;
        try {
          const prevGrid = ctx.grid.visible;
          const prevAxes = ctx.axes.visible;
          const prevBox = ctx.boxHelper.visible;
          const prevHelper = ctx.transformHelper.visible;
          const prevFloor = ctx.floor.visible;

          ctx.grid.visible = false;
          ctx.axes.visible = false;
          ctx.boxHelper.visible = false;
          ctx.transformHelper.visible = false;
          ctx.floor.visible = false;

          const prevPos = ctx.camera.position.clone();
          const prevTarget = ctx.orbit.target.clone();
          const snapGoal = getCameraGoal('persp', Math.max(3.6, ctx.baseDistance * 0.92), ctx.targetY);
          ctx.camera.position.copy(snapGoal.pos);
          ctx.camera.lookAt(snapGoal.target);

          ctx.renderer.render(ctx.scene, ctx.camera);

          const src = ctx.renderer.domElement;
          const thumbCanvas = document.createElement('canvas');
          thumbCanvas.width = 240;
          thumbCanvas.height = 180;
          const tctx = thumbCanvas.getContext('2d');
          let dataUrl: string | undefined;
          if (tctx) {
            const grad = tctx.createLinearGradient(0, 0, 0, 180);
            grad.addColorStop(0, '#182031');
            grad.addColorStop(1, '#0b1019');
            tctx.fillStyle = grad;
            tctx.fillRect(0, 0, 240, 180);
            const srcRatio = src.width / Math.max(1, src.height);
            const dstRatio = 240 / 180;
            let dw = 240;
            let dh = 180;
            if (srcRatio > dstRatio) {
              dw = 180 * srcRatio;
            } else {
              dh = 240 / srcRatio;
            }
            tctx.drawImage(src, (240 - dw) / 2, (180 - dh) / 2, dw, dh);
            dataUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);
          }

          ctx.camera.position.copy(prevPos);
          ctx.orbit.target.copy(prevTarget);
          ctx.camera.lookAt(prevTarget);

          ctx.grid.visible = prevGrid;
          ctx.axes.visible = prevAxes;
          ctx.boxHelper.visible = prevBox;
          ctx.transformHelper.visible = prevHelper;
          ctx.floor.visible = prevFloor;
          ctx.renderer.render(ctx.scene, ctx.camera);

          return dataUrl;
        } catch {
          return undefined;
        }
      },
    }));

    // Initialize Three.js viewport once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setSize(container.clientWidth || 320, container.clientHeight || 320);
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();

      // Subtle PBR room reflections for chrome rims, plastic bodies, and glass
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.65;

      const camera = new THREE.PerspectiveCamera(
        38,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.08,
        140
      );
      camera.position.set(5.2, 3.6, 6.2);

      // Three-point studio lighting
      const hemi = new THREE.HemisphereLight('#e0e7ff', '#1e293b', 1.05);
      scene.add(hemi);

      const key = new THREE.DirectionalLight('#fff7ed', 1.55);
      key.position.set(6, 11, 7);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 36;
      const d = 9;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.bias = -0.0005;
      scene.add(key);

      const rim = new THREE.DirectionalLight('#38bdf8', 0.85);
      rim.position.set(-7, 5, -6);
      scene.add(rim);

      const fill = new THREE.DirectionalLight('#cbd5e1', 0.45);
      fill.position.set(-5, 2.5, 6);
      scene.add(fill);

      // Studio matte floor
      const floorGeo = new THREE.CircleGeometry(11, 48);
      const floorMat = new THREE.MeshStandardMaterial({
        color: '#0f1623',
        roughness: 0.94,
        metalness: 0.05,
        transparent: true,
        opacity: 0.72,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.004;
      floor.receiveShadow = true;
      scene.add(floor);

      // Metric Blender-style grid
      const grid = new THREE.GridHelper(16, 32, '#f59e0b', '#334155');
      grid.position.y = 0.002;
      const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
      gridMats.forEach((gm, idx) => {
        gm.transparent = true;
        gm.opacity = idx === 0 ? 0.55 : 0.28;
      });
      scene.add(grid);

      // X (red) Y (green) Z (blue) origin axes
      const axes = new THREE.AxesHelper(2.2);
      axes.position.y = 0.01;
      scene.add(axes);

      const holder = new THREE.Group();
      scene.add(holder);

      // Selection bounding box helper
      const boxHelper = new THREE.BoxHelper(new THREE.Object3D(), 0xf59e0b);
      boxHelper.visible = false;
      scene.add(boxHelper);

      // OrbitControls
      const orbit = new OrbitControls(camera, renderer.domElement);
      orbit.enableDamping = true;
      orbit.dampingFactor = 0.08;
      orbit.minDistance = 1.6;
      orbit.maxDistance = 26;
      orbit.maxPolarAngle = Math.PI * 0.495;
      orbit.target.set(0, 1.3, 0);

      // TransformControls (Three.js r169+: must add getHelper() to scene!)
      const transform = new TransformControls(camera, renderer.domElement);
      transform.setSize(0.85);
      const transformHelper = transform.getHelper();
      scene.add(transformHelper);

      const emitTransform = (commit: boolean) => {
        const obj = transform.object;
        const c = ctxRef.current;
        if (!obj || !c) return;
        const partId = obj.userData.partId as string | undefined;
        if (!partId) return;
        const part = propsRef.current.assetParts?.find((p) => p.id === partId);
        if (!part) return;

        const m = propsRef.current.gizmoMode;
        if (m === 'translate') {
          propsRef.current.onPartTransformChange?.(
            partId,
            {
              x: Number(obj.position.x.toFixed(2)),
              y: Number(Math.max(0, obj.position.y).toFixed(2)),
              z: Number(obj.position.z.toFixed(2)),
            },
            commit
          );
        } else if (m === 'rotate') {
          propsRef.current.onPartTransformChange?.(
            partId,
            {
              rotX: Number(obj.rotation.x.toFixed(3)),
              rotY: Number(obj.rotation.y.toFixed(3)),
              rotZ: Number(obj.rotation.z.toFixed(3)),
            },
            commit
          );
        } else if (m === 'scale') {
          const base = c.lastScaleBaseline ?? {
            w: part.w,
            h: part.h,
            d: part.d,
            sx: 1,
            sy: 1,
            sz: 1,
          };
          const w = Math.max(0.08, Number((base.w * (obj.scale.x / Math.max(0.01, base.sx))).toFixed(2)));
          const h = Math.max(0.08, Number((base.h * (obj.scale.y / Math.max(0.01, base.sy))).toFixed(2)));
          const d = Math.max(0.08, Number((base.d * (obj.scale.z / Math.max(0.01, base.sz))).toFixed(2)));
          if (commit) {
            obj.scale.set(1, 1, 1);
            c.lastScaleBaseline = null;
          }
          propsRef.current.onPartTransformChange?.(partId, { w, h, d }, commit);
        }
      };

      const onDraggingChanged = (event: { value: unknown }) => {
        const dragging = Boolean(event.value);
        isGizmoDraggingRef.current = dragging;
        orbit.enabled = !dragging;
        const c = ctxRef.current;
        if (!c) return;
        if (dragging && transform.object) {
          const pid = transform.object.userData.partId as string | undefined;
          const part = propsRef.current.assetParts?.find((p) => p.id === pid);
          if (part) {
            c.lastScaleBaseline = {
              w: part.w,
              h: part.h,
              d: part.d,
              sx: transform.object.scale.x || 1,
              sy: transform.object.scale.y || 1,
              sz: transform.object.scale.z || 1,
            };
          }
        } else if (!dragging && transform.object) {
          emitTransform(true);
        }
      };

      const onObjectChange = () => {
        const c = ctxRef.current;
        if (!c) return;
        if (transform.object && c.boxHelper.visible) {
          c.boxHelper.update();
        }
        if (isGizmoDraggingRef.current) {
          emitTransform(false);
        }
      };

      transform.addEventListener('dragging-changed', onDraggingChanged);
      transform.addEventListener('objectChange', onObjectChange);

      // Direct raycast click selection (ignores orbit/gizmo drags)
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const handlePointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
        const c = ctxRef.current;
        if (c) c.camGoal = null;
      };

      const handlePointerUp = (e: PointerEvent) => {
        if (propsRef.current.mode !== 'asset' || !propsRef.current.onSelectPart) return;
        if (isGizmoDraggingRef.current) return;
        const moveDist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        if (moveDist > 5) return;

        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);

        const c = ctxRef.current;
        if (!c) return;
        const hits = raycaster.intersectObjects(c.holder.children, true);
        const hitWithPart = hits.find((h) => {
          let curr: THREE.Object3D | null = h.object;
          while (curr && curr !== c.holder) {
            if (curr.userData.partId && curr.visible) return true;
            curr = curr.parent;
          }
          return false;
        });

        if (hitWithPart) {
          let curr: THREE.Object3D | null = hitWithPart.object;
          while (curr && curr !== c.holder) {
            if (curr.userData.partId) {
              propsRef.current.onSelectPart(curr.userData.partId as string);
              return;
            }
            curr = curr.parent;
          }
        }
      };

      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);

      const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      ctxRef.current = {
        renderer,
        scene,
        camera,
        orbit,
        transform,
        transformHelper,
        holder,
        grid,
        axes,
        floor,
        boxHelper,
        partNodes: new Map(),
        activeRig: null,
        disposables: [],
        maxAniso,
        targetY: 1.3,
        baseDistance: 6.8,
        camGoal: null,
        lastScaleBaseline: null,
      };

      const handleResize = () => {
        if (!container) return;
        const w = Math.max(120, container.clientWidth);
        const h = Math.max(120, container.clientHeight);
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

        const c = ctxRef.current;
        if (!c) return;

        if (c.camGoal) {
          const t = 1 - Math.exp(-8 * dt);
          c.camera.position.lerp(c.camGoal.pos, t);
          c.orbit.target.lerp(c.camGoal.target, t);
          if (c.camera.position.distanceTo(c.camGoal.pos) < 0.03) {
            c.camera.position.copy(c.camGoal.pos);
            c.orbit.target.copy(c.camGoal.target);
            c.camGoal = null;
          }
        } else if (propsRef.current.autoRotate && !isGizmoDraggingRef.current) {
          c.orbit.autoRotate = true;
          c.orbit.autoRotateSpeed = 2.0;
        } else {
          c.orbit.autoRotate = false;
        }

        c.orbit.update();
        if (c.boxHelper.visible) {
          c.boxHelper.update();
        }
        renderer.render(scene, camera);
      };

      rafId = window.requestAnimationFrame(animate);

      return () => {
        window.cancelAnimationFrame(rafId);
        resizeObs.disconnect();
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
        renderer.domElement.removeEventListener('pointerup', handlePointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        transform.removeEventListener('dragging-changed', onDraggingChanged);
        transform.removeEventListener('objectChange', onObjectChange);
        transform.detach();
        transform.dispose();
        orbit.dispose();

        const current = ctxRef.current;
        if (current) {
          if (current.activeRig) {
            disposeCharacterRig(current.activeRig);
            current.activeRig = null;
          }
          current.disposables.forEach((item) => item.dispose());
          current.disposables = [];
        }
        floorGeo.dispose();
        floorMat.dispose();
        grid.geometry.dispose();
        gridMats.forEach((m) => m.dispose());
        axes.geometry.dispose();
        (axes.material as THREE.Material).dispose();
        boxHelper.dispose();
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        ctxRef.current = null;
      };
    }, []);

    // Update grid & gizmo settings cleanly without rebuild
    useEffect(() => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      ctx.grid.visible = showGrid;
      ctx.axes.visible = showGrid;
    }, [showGrid]);

    useEffect(() => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      ctx.transform.setMode(gizmoMode);
      ctx.transform.setSpace(gizmoSpace);
      if (snapStep > 0) {
        ctx.transform.setTranslationSnap(snapStep);
        ctx.transform.setRotationSnap(THREE.MathUtils.degToRad(15));
        ctx.transform.setScaleSnap(0.05);
      } else {
        ctx.transform.setTranslationSnap(null);
        ctx.transform.setRotationSnap(null);
        ctx.transform.setScaleSnap(null);
      }
    }, [gizmoMode, gizmoSpace, snapStep]);

    // Rebuild character or asset geometry only when structural signature changes
    useEffect(() => {
      const ctx = ctxRef.current;
      if (!ctx) return;

      if (mode === 'character' && characterConfig) {
        lastGeoSigRef.current = '';
        ctx.transform.detach();
        ctx.boxHelper.visible = false;
        ctx.partNodes.clear();

        while (ctx.holder.children.length > 0) {
          ctx.holder.remove(ctx.holder.children[0]);
        }
        if (ctx.activeRig) {
          disposeCharacterRig(ctx.activeRig);
          ctx.activeRig = null;
        }
        ctx.disposables.forEach((item) => item.dispose());
        ctx.disposables = [];

        const rig = createCharacterRig(characterConfig, ctx.maxAniso, 0);
        rig.root.position.set(0, 0, 0);
        rig.root.rotation.y = 0;
        rig.selectionRing.visible = false;
        ctx.holder.add(rig.root);
        ctx.activeRig = rig;

        const scale = Math.max(0.65, characterConfig.scale || 1);
        ctx.targetY = 1.2 * scale;
        ctx.baseDistance = 4.9 * scale;
        ctx.orbit.target.set(0, ctx.targetY, 0);
        return;
      }

      if (mode === 'asset' && assetParts) {
        if (geoSig === lastGeoSigRef.current && ctx.partNodes.size > 0) {
          // Fast path: only sync positions / rotations in place without geometry rebuild
          if (!isGizmoDraggingRef.current) {
            for (const part of assetParts) {
              const node = ctx.partNodes.get(part.id);
              if (node) {
                node.position.set(part.x, part.y, part.z);
                node.rotation.order = 'YXZ';
                node.rotation.set(part.rotX ?? 0, part.rotY ?? 0, part.rotZ ?? 0);
                node.visible = part.visible !== false;
              }
            }
          }
          return;
        }

        const wasEmpty = lastGeoSigRef.current === '';
        lastGeoSigRef.current = geoSig;
        ctx.transform.detach();

        while (ctx.holder.children.length > 0) {
          ctx.holder.remove(ctx.holder.children[0]);
        }
        if (ctx.activeRig) {
          disposeCharacterRig(ctx.activeRig);
          ctx.activeRig = null;
        }
        ctx.disposables.forEach((item) => item.dispose());
        ctx.disposables = [];

        const assetDisposables: (THREE.Material | THREE.BufferGeometry)[] = [];
        const { group, radius, height, partNodes } = buildCustomPartsGroup(
          assetParts,
          assetDisposables,
          { includeHidden: true }
        );
        ctx.disposables.push(...assetDisposables);
        ctx.holder.add(group);
        ctx.partNodes = partNodes;

        ctx.targetY = Math.max(0.45, height * 0.45);
        ctx.baseDistance = Math.max(3.6, Math.max(radius * 2.55, height * 1.9));

        if (wasEmpty) {
          const initial = getCameraGoal('persp', ctx.baseDistance, ctx.targetY);
          ctx.camera.position.copy(initial.pos);
          ctx.orbit.target.copy(initial.target);
          ctx.orbit.update();
        }
      }
    }, [mode, characterConfig, assetParts, geoSig]);

    // Attach TransformControls + BoxHelper to the selected part node
    useEffect(() => {
      const ctx = ctxRef.current;
      if (!ctx) return;

      if (mode !== 'asset' || !selectedPartId) {
        ctx.transform.detach();
        ctx.boxHelper.visible = false;
        return;
      }

      const node = ctx.partNodes.get(selectedPartId);
      const part = assetParts?.find((p) => p.id === selectedPartId);
      if (!node || !part || part.visible === false) {
        ctx.transform.detach();
        ctx.boxHelper.visible = false;
        return;
      }

      ctx.boxHelper.setFromObject(node);
      ctx.boxHelper.visible = true;

      if (part.locked) {
        ctx.transform.detach();
      } else {
        ctx.transform.attach(node);
      }
    }, [mode, selectedPartId, assetParts, geoSig]);

    return (
      <div className="relative h-full min-h-[300px] w-full overflow-hidden rounded-xl border border-white/15 bg-gradient-to-b from-[#1a2232] via-[#121826] to-[#0c111b] select-none">
        <div ref={containerRef} className="h-full w-full touch-none" />

        {contextLost && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d111a]/95 p-4 text-center">
            <p className="text-xs font-semibold text-white">Rendu 3D momentanément interrompu</p>
            <p className="mt-1 text-[11px] text-white/60">
              Votre modèle est conservé. Patientez quelques instants ou changez d’onglet pour relancer la vue.
            </p>
          </div>
        )}

        {/* Discreet static camera controls (no heavy backdrop-blur over WebGL) */}
        <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border border-white/12 bg-[#0d121c]/90 p-1">
          {(
            [
              { id: 'front', label: 'Face' },
              { id: 'side', label: 'Côté' },
              { id: 'top', label: 'Dessus' },
              { id: 'persp', label: 'Persp' },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                const ctx = ctxRef.current;
                if (!ctx) return;
                ctx.camGoal = getCameraGoal(v.id, ctx.baseDistance, ctx.targetY);
                setAutoRotate(false);
              }}
              className="rounded px-2 py-1 text-[10px] font-semibold text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {v.label}
            </button>
          ))}
        </div>

        {/* Compact axis legend & auto-rotate */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <div className="hidden sm:flex items-center gap-2 rounded-md border border-white/12 bg-[#0d121c]/90 px-2 py-1 font-mono text-[10px]">
            <span className="text-rose-400">X</span>
            <span className="text-emerald-400">Y</span>
            <span className="text-sky-400">Z</span>
          </div>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            title={autoRotate ? 'Arrêter la rotation auto' : 'Rotation auto'}
            className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              autoRotate
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-white/15 bg-[#0d121c]/90 text-white/70 hover:text-white'
            }`}
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const ctx = ctxRef.current;
              if (!ctx) return;
              ctx.camGoal = getCameraGoal('persp', ctx.baseDistance, ctx.targetY);
            }}
            title="Recentrer la caméra"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#0d121c]/90 text-white/70 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Discreet interaction hint */}
        <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-white/10 bg-[#0d121c]/85 px-2 py-1 text-[10px] font-medium text-white/65">
          {mode === 'asset'
            ? 'Clic: sélectionner · Glisser: orbite · Molette: zoom'
            : 'Glisser: tourner · Molette: zoom'}
        </div>
      </div>
    );
  }
);
