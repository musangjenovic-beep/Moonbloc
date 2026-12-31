import * as THREE from 'three';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportGeometryToOBJ(geometry: THREE.BufferGeometry, title = 'sculpture') {
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const indexAttr = geometry.getIndex();

  const lines: string[] = [
    `# Atelier Sculpt IA - Export OBJ`,
    `# Sommets: ${posAttr.count}`,
    `o ${title.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
  ];

  for (let i = 0; i < posAttr.count; i++) {
    lines.push(
      `v ${posAttr.getX(i).toFixed(6)} ${posAttr.getY(i).toFixed(6)} ${posAttr.getZ(i).toFixed(6)}`
    );
  }

  if (normAttr) {
    for (let i = 0; i < normAttr.count; i++) {
      lines.push(
        `vn ${normAttr.getX(i).toFixed(5)} ${normAttr.getY(i).toFixed(5)} ${normAttr.getZ(i).toFixed(5)}`
      );
    }
  }

  if (indexAttr) {
    const arr = indexAttr.array;
    for (let i = 0; i < arr.length; i += 3) {
      const a = arr[i] + 1;
      const b = arr[i + 1] + 1;
      const c = arr[i + 2] + 1;
      if (normAttr) {
        lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
      } else {
        lines.push(`f ${a} ${b} ${c}`);
      }
    }
  } else {
    for (let i = 0; i < posAttr.count; i += 3) {
      const a = i + 1;
      const b = i + 2;
      const c = i + 3;
      lines.push(`f ${a} ${b} ${c}`);
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${title.toLowerCase().replace(/\s+/g, '_')}.obj`);
}

export function exportGeometryToSTL(geometry: THREE.BufferGeometry, title = 'sculpture') {
  const posAttr = geometry.getAttribute('position');
  const indexAttr = geometry.getIndex();
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);

  const bufferLength = 84 + triCount * 50;
  const buffer = new ArrayBuffer(bufferLength);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const headerText = `Atelier Sculpt IA STL - ${title}`.slice(0, 79);
  for (let i = 0; i < headerText.length; i++) {
    view.setUint8(i, headerText.charCodeAt(i));
  }
  view.setUint32(80, triCount, true);

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  let offset = 84;
  for (let t = 0; t < triCount; t++) {
    const ia = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const ib = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const ic = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    pA.fromBufferAttribute(posAttr, ia);
    pB.fromBufferAttribute(posAttr, ib);
    pC.fromBufferAttribute(posAttr, ic);

    cb.subVectors(pC, pB);
    ab.subVectors(pA, pB);
    cb.cross(ab).normalize();

    // Normal
    view.setFloat32(offset, cb.x, true);
    view.setFloat32(offset + 4, cb.y, true);
    view.setFloat32(offset + 8, cb.z, true);
    // Vertex 1
    view.setFloat32(offset + 12, pA.x, true);
    view.setFloat32(offset + 16, pA.y, true);
    view.setFloat32(offset + 20, pA.z, true);
    // Vertex 2
    view.setFloat32(offset + 24, pB.x, true);
    view.setFloat32(offset + 28, pB.y, true);
    view.setFloat32(offset + 32, pB.z, true);
    // Vertex 3
    view.setFloat32(offset + 36, pC.x, true);
    view.setFloat32(offset + 40, pC.y, true);
    view.setFloat32(offset + 44, pC.z, true);
    // Attribute byte count
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  triggerDownload(blob, `${title.toLowerCase().replace(/\s+/g, '_')}.stl`);
}
