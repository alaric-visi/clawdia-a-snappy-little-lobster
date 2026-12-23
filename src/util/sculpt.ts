import * as THREE from 'three';
import { TAU, clamp } from './math';

export type Curve = (s: number) => number;

/** A smooth curve through `[position, value]` points that never overshoots them. */
export function curve(points: readonly (readonly [number, number])[]): Curve {
  const n = points.length;
  const slope = (i: number): number => (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  const tangents = points.map((_, i) => {
    if (i === 0) return slope(0);
    if (i === n - 1) return slope(n - 2);
    const a = slope(i - 1);
    const b = slope(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b); // flat at peaks, harmonic mean elsewhere
  });
  return (s) => {
    let i = 0;
    while (i < n - 2 && s > points[i + 1][0]) i++;
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const w = x1 - x0;
    const t = clamp((s - x0) / w, 0, 1);
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      y0 * (2 * t3 - 3 * t2 + 1) + tangents[i] * w * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + tangents[i + 1] * w * (t3 - t2)
    );
  };
}

/** A bump of height 1 centred on 0, `width` wide. */
export const bump = (x: number, width: number): number => Math.exp(-((x / width) ** 2));

/** Shortest signed distance between two angles. */
export const angleGap = (a: number, b: number): number => {
  const d = (a - b) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};

export interface LoftShape {
  /** Centre line; `s` runs 0–1. */
  x?: Curve;
  y?: Curve;
  z: Curve;
  /** Half width and half height of the cross-section; round if `ry` is left out. */
  rx: Curve;
  ry?: Curve;
  /** Multiplies the radius at an angle (0 = side, π/2 = top) to carve ridges and grooves. */
  carve?: (s: number, angle: number) => number;
  /** Keeps every ring upright instead of tilting it with the curve, for sharp bends in thick shapes. */
  upright?: boolean;
  /** Pushes rings along +z without turning them, to fold an open end back inside itself. */
  tuck?: Curve;
  /** Rings along the length and points around each ring. */
  rings: number;
  around: number;
}

const zero: Curve = () => 0;
const UP = new THREE.Vector3(0, 1, 0);

/** Sweeps an oval cross-section along a curve: the shape behind almost every part of Clawdia. */
export function loft(shape: LoftShape): THREE.BufferGeometry {
  const { x = zero, y = zero, z, rx, ry = rx, carve = () => 1, tuck = zero, upright = false, rings, around } = shape;
  const positions = new Float32Array((rings + 1) * around * 3);
  const index: number[] = [];
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const top = new THREE.Vector3();
  const E = 1e-3;
  for (let i = 0, o = 0; i <= rings; i++) {
    const s = i / rings;
    const a = Math.max(0, s - E);
    const b = Math.min(1, s + E);
    tangent.set(upright ? 0 : x(b) - x(a), upright ? 0 : y(b) - y(a), z(b) - z(a)).normalize();
    side.crossVectors(UP, tangent).normalize();
    top.crossVectors(tangent, side);
    const w = rx(s);
    const h = ry(s);
    for (let j = 0; j < around; j++, o += 3) {
      const angle = (j / around) * TAU;
      const k = carve(s, angle);
      const u = Math.cos(angle) * w * k;
      const v = Math.sin(angle) * h * k;
      positions[o] = x(s) + side.x * u + top.x * v;
      positions[o + 1] = y(s) + side.y * u + top.y * v;
      positions[o + 2] = z(s) + tuck(s) + side.z * u + top.z * v;
      if (i < rings) {
        const p = i * around + j;
        const q = i * around + ((j + 1) % around);
        index.push(p, q, p + around, q, q + around, p + around);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A slightly curved spike pointing along +z, `length` long. */
export function spike(radius: number, length: number, hook = 0, around = 8): THREE.BufferGeometry {
  return loft({
    y: (s) => hook * s * s,
    z: (s) => s * length,
    rx: (s) => radius * Math.pow(1 - s, 0.8),
    rings: 6,
    around,
  });
}

/** An ellipsoid. */
export function ball(rx: number, ry: number, rz: number, detail = 12): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, detail * 2, detail).scale(rx, ry, rz);
}
