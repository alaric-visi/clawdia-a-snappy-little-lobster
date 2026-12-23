import * as THREE from 'three';
import { TAU, lerp } from '../util/math';
import { rand } from '../util/random';

const SEGS = 30;
const AROUND = 6;
const VERTS = (SEGS + 1) * AROUND;

interface Antenna {
  side: number;
  long: boolean;
  base: THREE.Vector3;
  ph: number;
}

/** Two long whips and two short feelers, rooted beside the rostrum. */
const ROOTS: [number, boolean, number, number, number][] = [
  [-1, true, 0.25, 0.02, 0.9], [1, true, 0.25, 0.02, 0.9], [-1, false, 0.07, 0.06, 1.0], [1, false, 0.07, 0.06, 1.0],
];

const points = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3());
const tangent = new THREE.Vector3();
const normal = new THREE.Vector3();
const binormal = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Clawdia's whippy antennae: tubes swept along curves that are rebuilt every frame, in one mesh. */
export class Antennae {
  private readonly list: Antenna[];
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  /** Shiver left over from a jolt (1 = strong), and its clock. */
  private shiver = 0;

  constructor(parent: THREE.Object3D) {
    this.list = ROOTS.map(([side, long, x, y, z]) => ({
      side, long, base: new THREE.Vector3(side * x, y, z), ph: rand() * TAU,
    }));
    const total = VERTS * this.list.length;
    this.position = new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normal = new THREE.BufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('normal', this.normal);
    geometry.setAttribute('color', new THREE.BufferAttribute(this.paintBands(total), 3));
    geometry.setIndex(this.list.flatMap((_, a) => tubeIndex(a * VERTS)));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    parent.add(mesh);
  }

  /** Sends a shiver down the antennae. */
  jolt(strength: number): void {
    this.shiver = Math.max(this.shiver, strength);
  }

  /** Sways the antennae; `guard` (0–1) sweeps them up and back. */
  update(dt: number, t: number, guard: number): void {
    this.shiver *= Math.exp(-4.5 * dt);
    this.list.forEach((antenna, i) => {
      this.bend(antenna, t, guard);
      this.sweep(antenna, i * VERTS);
    });
    this.position.needsUpdate = this.normal.needsUpdate = true;
  }

  /** Lays the centre line out in `points`. */
  private bend({ side, long, base, ph }: Antenna, t: number, guard: number): void {
    const L = long ? 1.5 : 0.42;
    // The short pair reach forward under the rostrum; the long pair arch up and back.
    const rise = long ? 0.95 : 0.2;
    const curl = long ? 1.45 : 0.35;
    for (let i = 0; i <= SEGS; i++) {
      const s = i / SEGS;
      const whip = this.shiver * Math.sin(t * 46 - s * 11 + ph) * 0.12 * s;
      const sway = Math.sin(t * 1.5 + ph + s * 3.4) * 0.14 * s * (1 - 0.55 * guard) + whip;
      const lift = Math.sin(t * 2.1 + ph * 1.7 + s * 5.2) * 0.06 * s + whip * 0.8;
      points[i].set(
        base.x + side * (s * 0.62 * L + sway * 0.5),
        base.y + s * rise * L - s * s * 0.5 * rise * L + lift + guard * 0.22 * s,
        base.z + s * 0.75 * L - s * s * curl * L + sway - guard * 0.26 * s,
      );
    }
  }

  /** Wraps a tapering tube around `points`. */
  private sweep({ long }: Antenna, first: number): void {
    const thick = long ? 0.03 : 0.02;
    for (let i = 0, v = first; i <= SEGS; i++) {
      tangent.subVectors(points[Math.min(SEGS, i + 1)], points[Math.max(0, i - 1)]).normalize();
      normal.crossVectors(tangent, UP).normalize();
      binormal.crossVectors(normal, tangent);
      const r = lerp(thick, 0.004, Math.pow(i / SEGS, 0.6));
      for (let j = 0; j < AROUND; j++, v++) {
        const ca = COS[j];
        const sa = SIN[j];
        const nx = normal.x * ca + binormal.x * sa;
        const ny = normal.y * ca + binormal.y * sa;
        const nz = normal.z * ca + binormal.z * sa;
        this.normal.setXYZ(v, nx, ny, nz);
        this.position.setXYZ(v, points[i].x + nx * r, points[i].y + ny * r, points[i].z + nz * r);
      }
    }
  }

  /** Dark and pale rings that fade toward the tips. */
  private paintBands(total: number): Float32Array {
    const colours = new Float32Array(total * 3);
    const deep = new THREE.Color('#b23a18');
    const pale = new THREE.Color('#f6a463');
    const c = new THREE.Color();
    for (let v = 0; v < total; v++) {
      const ring = Math.floor((v % VERTS) / AROUND);
      c.copy(deep).lerp(pale, ring % 4 < 2 ? 0.15 : 0.55 + (0.45 * ring) / SEGS).toArray(colours, v * 3);
    }
    return colours;
  }
}

const COS = Array.from({ length: AROUND }, (_, j) => Math.cos((j / AROUND) * TAU));
const SIN = Array.from({ length: AROUND }, (_, j) => Math.sin((j / AROUND) * TAU));

/** Triangles for one open tube whose vertices start at `first`. */
function tubeIndex(first: number): number[] {
  const index: number[] = [];
  for (let i = 0; i < SEGS; i++) {
    for (let j = 0; j < AROUND; j++) {
      const a = first + i * AROUND + j;
      const b = first + i * AROUND + ((j + 1) % AROUND);
      index.push(a, b, a + AROUND, b, b + AROUND, a + AROUND);
    }
  }
  return index;
}
