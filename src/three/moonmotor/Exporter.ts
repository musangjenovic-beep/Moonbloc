/**
 * Moonbloc 3D Engine — GLB / GLTF Exporter
 * Exports geometry, PBR materials/textures, skeleton, skinning weights,
 * morph targets, and AnimationClips compatible with Three.js & Moonbloc.
 */

import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export interface ExportGLBOptions {
  binary?: boolean;
  animations?: THREE.AnimationClip[];
  filename?: string;
  /** Hint indicating the exported object was prepared at maximum quality */
  maxQuality?: boolean;
}

export function exportObjectToGLB(
  object: THREE.Object3D,
  options: ExportGLBOptions = {}
): Promise<Blob> {
  const binary = options.binary ?? true;
  const exporter = new GLTFExporter();

  return new Promise((resolve, reject) => {
    exporter.parse(
      object,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(new Blob([result], { type: 'model/gltf-binary' }));
        } else {
          const json = JSON.stringify(result, null, 2);
          resolve(new Blob([json], { type: 'model/gltf+json' }));
        }
      },
      (error) => {
        reject(error instanceof Error ? error : new Error(String(error)));
      },
      {
        binary,
        animations: options.animations ?? [],
        onlyVisible: true,
        includeCustomExtensions: false,
      }
    );
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
