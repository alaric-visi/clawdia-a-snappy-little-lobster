import * as THREE from 'three';
import { MOTION } from '../util/env';
import { TAU } from '../util/math';
import { rand, rr } from '../util/random';
import { paintRay } from './textures';

interface Ray {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  base: number;
  ph: number;
  speed: number;
  rot: number;
}

export interface SunRays {
  /** Shimmers the rays; `intensity` scales their opacity for day or night. */
  update(t: number, color: THREE.Color, intensity: number): void;
}

/** Slanted shafts of light falling from the upper left. */
export function createSunRays(scene: THREE.Scene): SunRays {
  const texture = paintRay();
  const rays: Ray[] = [];
  for (let i = 0; i < 7; i++) {
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      color: 0xffffff,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(rr(0.9, 2.4), 17), material);
    mesh.position.set(-8 + i * 2.6 + rr(-0.8, 0.8), 3.6, rr(-9, -3));
    mesh.rotation.z = 0.3 + rr(-0.05, 0.05);
    scene.add(mesh);
    rays.push({ mesh, base: rr(0.07, 0.16), ph: rand() * TAU, speed: rr(0.25, 0.6), rot: mesh.rotation.z });
  }

  return {
    update(t, color, intensity) {
      for (const r of rays) {
        r.mesh.material.color.copy(color);
        r.mesh.material.opacity = r.base * intensity * (0.6 + 0.4 * Math.sin(t * r.speed + r.ph));
        r.mesh.rotation.z = r.rot + Math.sin(t * 0.15 + r.ph) * 0.03 * MOTION;
      }
    },
  };
}
