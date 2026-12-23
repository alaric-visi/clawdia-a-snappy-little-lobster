import * as THREE from 'three';
import { TAU } from '../util/math';
import { createRandom } from '../util/random';
import { sandAt } from './terrain';

const COUNT = 170;
const COLOURS = ['#7d827c', '#a3906f', '#6b655d', '#b8a684', '#8c705a'];

/** Small stones scattered over the sand, thinning out from the edges toward the middle. */
export function createPebbles(scene: THREE.Scene): void {
  const { rand, rr } = createRandom(1201);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), material, COUNT);
  const place = new THREE.Object3D();
  const colour = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    // Loose drifts rather than an even sprinkle.
    const drift = Math.floor(rand() * 13);
    const x = Math.sin(drift * 2.4) * (1.5 + drift * 0.45) + rr(-0.7, 0.7);
    const z = -3.5 + Math.cos(drift * 3.7) * 4.6 + rr(-0.6, 0.6);
    const size = 0.014 + 0.05 * rand() ** 3;
    place.position.set(x, sandAt(x, z) + size * 0.25, z);
    place.rotation.set(rr(-0.3, 0.3), rand() * TAU, rr(-0.3, 0.3));
    place.scale.set(size * rr(1, 1.6), size * rr(0.55, 0.85), size);
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
    mesh.setColorAt(i, colour.set(COLOURS[Math.floor(rand() * COLOURS.length)]));
  }
  mesh.receiveShadow = true;
  scene.add(mesh);
}
