declare module 'vanta/dist/vanta.clouds2.min' {
  import type * as THREE from 'three';

  export interface VantaClouds2Options {
    el: HTMLElement;
    THREE?: typeof THREE;
    mouseControls?: boolean;
    touchControls?: boolean;
    gyroControls?: boolean;
    minHeight?: number;
    minWidth?: number;
    scale?: number;
    scaleMobile?: number;
    backgroundColor?: number;
    skyColor?: number;
    cloudColor?: number;
    lightColor?: number;
    speed?: number;
    texturePath?: string;
    forceAnimate?: boolean;
  }

  export interface VantaEffectInstance {
    destroy: () => void;
    resize: () => void;
    setOptions: (opts: Partial<VantaClouds2Options>) => void;
    renderer?: THREE.WebGLRenderer | null;
    scene?: THREE.Scene | null;
    uniforms?: Record<string, { value: unknown }>;
  }

  export default function CLOUDS2(options: VantaClouds2Options): VantaEffectInstance;
}
