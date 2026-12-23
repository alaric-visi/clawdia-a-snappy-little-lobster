import * as THREE from 'three';

/** Chooses the colour of one vertex, given its position and normal. */
export type Shade = (out: THREE.Color, p: THREE.Vector3, n: THREE.Vector3) => void;

/** Colours a geometry's vertices, replacing any colours it had. */
export function paint(geometry: THREE.BufferGeometry, shade: Shade): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const colours = new Float32Array(position.count * 3);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    shade(c, p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i));
    c.toArray(colours, i * 3);
  }
  return geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}
