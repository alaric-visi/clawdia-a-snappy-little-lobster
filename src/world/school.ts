import * as THREE from 'three';
import { MOTION } from '../util/env';
import { TAU } from '../util/math';
import { rand, rr } from '../util/random';

interface Fish {
  group: THREE.Group;
  tail: THREE.Group;
  offset: THREE.Vector3;
  lag: number;
  ph: number;
}

export interface School {
  /** Shared body material, recoloured by the theme. */
  bodyMaterial: THREE.MeshStandardMaterial;
  tailMaterial: THREE.MeshStandardMaterial;
  update(t: number): void;
}

/** A distant school of tiny fish circling behind the kelp. */
export function createSchool(scene: THREE.Scene): School {
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: '#3f86b3', roughness: 0.45, metalness: 0.15 });
  const tailMaterial = new THREE.MeshStandardMaterial({ color: '#3f86b3', roughness: 0.5, side: THREE.DoubleSide });
  const bodyGeometry = new THREE.SphereGeometry(1, 14, 10);
  const tailGeometry = new THREE.BufferGeometry();
  tailGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0.13, -0.2, 0, -0.13, -0.2]), 3),
  );
  tailGeometry.computeVertexNormals();

  const fish: Fish[] = [];
  for (let i = 0; i < 9; i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.scale.set(0.085, 0.075, 0.26);
    group.add(body);
    const tail = new THREE.Group();
    tail.position.z = -0.22;
    tail.add(new THREE.Mesh(tailGeometry, tailMaterial));
    group.add(tail);
    scene.add(group);
    fish.push({
      group,
      tail,
      offset: new THREE.Vector3(rr(-0.7, 0.7), rr(-0.45, 0.45), rr(-0.6, 0.6)),
      lag: i * 0.03 + rr(0, 0.02),
      ph: rand() * TAU,
    });
  }

  const ahead = new THREE.Vector3();
  return {
    bodyMaterial,
    tailMaterial,
    update(t) {
      for (const f of fish) {
        const a = t * 0.11 * MOTION - f.lag;
        const x = 12.5 * Math.cos(a) + f.offset.x;
        const z = -12 + 3.5 * Math.sin(a) + f.offset.z;
        const y = 1.7 + 0.5 * Math.sin(a * 1.7) + f.offset.y + Math.sin(t * 2 + f.ph) * 0.05;
        f.group.position.set(x, y, z);
        f.group.lookAt(ahead.set(x - 12.5 * Math.sin(a), y + 0.085 * Math.cos(a * 1.7), z + 3.5 * Math.cos(a)));
        f.tail.rotation.y = Math.sin(t * 11 + f.ph) * 0.45;
      }
    },
  };
}
