import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../util/math';
import { rand, rr } from '../util/random';
import type { View } from '../view';
import type { Bubbles } from './bubbles';
import { sandAt } from './terrain';

/** At most this many flakes are in the water; dropping more removes the oldest. */
const MAX_FLAKES = 10;
/** How close a flake must be to Clawdia's mouth to be eaten. */
export const EAT_RADIUS = 0.45;

interface Flake {
  mesh: THREE.Mesh;
  /** Seconds since it was dropped. */
  t: number;
  ph: number;
  spin: number;
  landed: boolean;
  landT: number;
}

/** Fish-food flakes that sink, settle on the sand and fade, unless Clawdia gets them first. */
export class FoodFlakes {
  private readonly scene: THREE.Scene;
  private readonly bubbles: Bubbles;
  private readonly view: View;
  private readonly flakes: Flake[] = [];
  private readonly geometry: THREE.BufferGeometry;
  private readonly materials: THREE.MeshStandardMaterial[];
  private readonly tmp = new THREE.Vector3();

  constructor(scene: THREE.Scene, bubbles: Bubbles, view: View) {
    this.scene = scene;
    this.bubbles = bubbles;
    this.view = view;
    this.geometry = new THREE.DodecahedronGeometry(0.08, 0);
    this.geometry.scale(1.1, 0.45, 0.9);
    this.materials = ['#ff7a3d', '#ffb23f', '#8fd14f', '#ff5e7a'].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true }),
    );
  }

  get count(): number {
    return this.flakes.length;
  }

  /** Drops one to three flakes near `p`, kept inside the visible water. */
  drop(p: THREE.Vector3): void {
    const x = clamp(p.x, -this.view.halfWidth + 0.35, this.view.halfWidth - 0.35);
    const y = clamp(p.y, sandAt(x, p.z) + 0.4, this.view.top - 0.35);
    const n = 1 + (rand() < 0.55 ? 1 : 0) + (rand() < 0.3 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      if (this.flakes.length >= MAX_FLAKES) {
        const oldest = this.flakes.shift();
        if (oldest) this.scene.remove(oldest.mesh);
      }
      const m = new THREE.Mesh(this.geometry, this.materials[Math.floor(rand() * this.materials.length)]);
      m.position.set(x + rr(-0.18, 0.18), y + rr(-0.1, 0.1), p.z + rr(-0.15, 0.15));
      m.rotation.set(rand() * TAU, rand() * TAU, rand() * TAU);
      m.scale.setScalar(0.001);
      this.scene.add(m);
      this.flakes.push({ mesh: m, t: 0, ph: rand() * TAU, spin: rr(-2, 2), landed: false, landT: 0 });
    }
    for (let i = 0; i < 3; i++) {
      this.bubbles.spawn(this.tmp.set(x + rr(-0.1, 0.1), y, p.z), rr(0.04, 0.07), 0, 0.3, 0);
    }
  }

  /** Position of the flake closest to `to`, or null if there is none. */
  nearest(to: THREE.Vector3): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestD = Infinity;
    for (const f of this.flakes) {
      const d = f.mesh.position.distanceToSquared(to);
      if (d < bestD) {
        bestD = d;
        best = f.mesh.position;
      }
    }
    return best;
  }

  /**
   * Sinks, settles and fades the flakes. Any within reach of `mouth` are eaten
   * (pass null when nobody is eating). Returns how many were eaten.
   */
  update(dt: number, mouth: THREE.Vector3 | null): number {
    let eaten = 0;
    for (let i = this.flakes.length - 1; i >= 0; i--) {
      const f = this.flakes[i];
      const m = f.mesh;
      f.t += dt;
      let fade = 1;
      if (!f.landed) {
        m.position.y -= 0.24 * dt;
        m.position.x += Math.sin(f.t * 2.2 + f.ph) * 0.14 * dt;
        m.rotation.x += f.spin * dt;
        m.rotation.z += f.spin * 0.6 * dt;
        const floor = sandAt(m.position.x, m.position.z) + 0.06;
        if (m.position.y <= floor) {
          m.position.y = floor;
          f.landed = true;
          f.landT = f.t;
        }
      } else {
        fade = 1 - smoothstep(10, 13, f.t - f.landT);
        if (fade <= 0) {
          this.remove(i);
          continue;
        }
      }
      m.scale.setScalar(Math.max(0.001, smoothstep(0, 0.25, f.t) * fade));
      if (mouth && mouth.distanceTo(m.position) < EAT_RADIUS) {
        this.remove(i);
        eaten++;
      }
    }
    return eaten;
  }

  private remove(index: number): void {
    this.scene.remove(this.flakes[index].mesh);
    this.flakes.splice(index, 1);
  }
}
