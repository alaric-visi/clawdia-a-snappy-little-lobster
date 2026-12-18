import * as THREE from 'three';
import { rand, rr } from '../util/random';
import type { Bubbles } from './bubbles';
import { sandAt } from './terrain';

interface Vent {
  x: number;
  y: number;
  z: number;
  /** Seconds until the next bubble or the next burst. */
  t: number;
  /** Bubbles left in the current burst. */
  burst: number;
}

export interface Vents {
  update(dt: number): void;
}

/** Two spots in the kelp that burp out little trains of bubbles now and then. */
export function createVents(bubbles: Bubbles): Vents {
  const vents: Vent[] = [
    { x: -3.9, z: -2.0, t: 1.0 },
    { x: 4.1, z: -2.6, t: 3.0 },
  ].map((v) => ({ ...v, y: sandAt(v.x, v.z) + 0.05, burst: 0 }));
  const at = new THREE.Vector3();

  return {
    update(dt) {
      for (const v of vents) {
        v.t -= dt;
        if (v.t > 0) continue;
        if (v.burst > 0) {
          bubbles.spawn(at.set(v.x + rr(-0.05, 0.05), v.y, v.z + rr(-0.05, 0.05)), rr(0.035, 0.08), 0, 0.2, 0);
          v.burst--;
          v.t = rr(0.06, 0.18);
        } else {
          v.burst = 4 + Math.floor(rand() * 7);
          v.t = rr(2.5, 6);
        }
      }
    },
  };
}
