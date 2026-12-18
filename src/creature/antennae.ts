import * as THREE from 'three';
import { TAU, lerp } from '../util/math';
import { rand } from '../util/random';

/** An open tube's index buffer for `segs` rings of `rad` vertices; positions are filled in later. */
function makeTubeGeometry(segs: number, rad: number): THREE.BufferGeometry {
  const count = (segs + 1) * rad;
  const idx: number[] = [];
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < rad; j++) {
      const a = i * rad + j;
      const b = i * rad + ((j + 1) % rad);
      const c = (i + 1) * rad + j;
      const d = (i + 1) * rad + ((j + 1) % rad);
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setIndex(idx);
  return geo;
}

interface Antenna {
  geo: THREE.BufferGeometry;
  pos: THREE.BufferAttribute;
  segs: number;
  rad: number;
  side: number;
  long: boolean;
  base: THREE.Vector3;
  pts: THREE.Vector3[];
  ph: number;
  r0: number;
  r1: number;
}

const tangent = new THREE.Vector3();
const up = new THREE.Vector3();
const normal = new THREE.Vector3();
const binormal = new THREE.Vector3();

/** Clawdia's whippy antennae: tubes swept along a curve that is rebuilt every frame. */
export class Antennae {
  private readonly parent: THREE.Object3D;
  private readonly list: Antenna[] = [];

  constructor(parent: THREE.Object3D) {
    this.parent = parent;
  }

  /** Adds a long or short antenna rooted at `base` (in the parent's space) on `side` (-1 left, 1 right). */
  add(side: number, long: boolean, base: THREE.Vector3): void {
    const segs = 14;
    const rad = 6;
    const geo = makeTubeGeometry(segs, rad);
    const material = new THREE.MeshStandardMaterial({ color: long ? '#e87a45' : '#d2623c', roughness: 0.62 });
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    this.parent.add(mesh);
    this.list.push({
      geo,
      pos: geo.getAttribute('position') as THREE.BufferAttribute,
      segs,
      rad,
      side,
      long,
      base,
      pts: Array.from({ length: segs + 1 }, () => new THREE.Vector3()),
      ph: rand() * TAU,
      r0: long ? 0.032 : 0.026,
      r1: 0.006,
    });
  }

  /** Sways the antennae; `guard` (0–1) sweeps them up and back. */
  update(t: number, guard: number): void {
    for (const a of this.list) {
      const { segs, rad, pts, pos } = a;
      const L = a.long ? 1 : 0.55;
      for (let i = 0; i <= segs; i++) {
        const s = i / segs;
        const sway = Math.sin(t * 1.5 + a.ph + s * 3.4) * 0.14 * s * (1 - 0.55 * guard);
        const sway2 = Math.sin(t * 2.1 + a.ph * 1.7 + s * 5.2) * 0.06 * s;
        pts[i].set(
          a.base.x + a.side * s * 0.95 * L + sway * a.side * 0.5,
          a.base.y + s * 0.55 * L - s * s * 0.22 * L + sway2 + guard * 0.2 * s,
          a.base.z + s * 0.85 * L - s * s * 1.75 * L + sway - guard * 0.26 * s,
        );
      }
      for (let i = 0; i <= segs; i++) {
        const s = i / segs;
        tangent.subVectors(pts[Math.min(segs, i + 1)], pts[Math.max(0, i - 1)]).normalize();
        up.set(0, 1, 0);
        if (Math.abs(tangent.dot(up)) > 0.9) up.set(1, 0, 0);
        normal.crossVectors(tangent, up).normalize();
        binormal.crossVectors(normal, tangent).normalize();
        const r = lerp(a.r0, a.r1, Math.pow(s, 0.7));
        for (let j = 0; j < rad; j++) {
          const ang = (j / rad) * TAU;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          pos.setXYZ(
            i * rad + j,
            pts[i].x + (normal.x * ca + binormal.x * sa) * r,
            pts[i].y + (normal.y * ca + binormal.y * sa) * r,
            pts[i].z + (normal.z * ca + binormal.z * sa) * r,
          );
        }
      }
      pos.needsUpdate = true;
      a.geo.computeVertexNormals();
    }
  }
}
