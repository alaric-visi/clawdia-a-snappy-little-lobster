import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bump, curve, loft } from '../util/sculpt';
import { TAU, smoothstep } from '../util/math';
import { type Shade, paint } from '../util/paint';
import { createRandom } from '../util/random';
import { sandAt } from './terrain';

const { rand, rr } = createRandom(2718);

/** Blends two colours up the height of a piece. */
function upward(from: string, to: string, height: number): Shade {
  const a = new THREE.Color(from);
  const b = new THREE.Color(to);
  return (out, p) => out.copy(a).lerp(b, smoothstep(0, height, p.y));
}

const standUp = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-Math.PI / 2);

/** Branching coral, each twig splitting into smaller ones. */
function branchingCoral(height: number, from: string, to: string): THREE.BufferGeometry {
  const twigs: THREE.BufferGeometry[] = [];
  const place = new THREE.Matrix4();
  const grow = (base: THREE.Matrix4, length: number, radius: number, depth: number): void => {
    const twig = standUp(loft({
      y: (s) => 0.12 * length * Math.sin(s * Math.PI),
      z: (s) => s * length,
      rx: (s) => radius * (1 - 0.35 * s) * Math.sqrt(1 - smoothstep(0.84, 1, s)), // rounded tip
      rings: 7,
      around: 6,
    }));
    twigs.push(twig.applyMatrix4(base));
    if (depth === 0) return;
    const forks = depth === 3 ? 4 : 2 + (rand() < 0.4 ? 1 : 0);
    for (let i = 0; i < forks; i++) {
      const turn = new THREE.Euler(rr(0.3, 0.75), (i / forks) * TAU + rr(-0.4, 0.4), 0, 'YXZ');
      place.makeRotationFromEuler(turn).setPosition(0, length * rr(0.72, 0.95), 0);
      grow(base.clone().multiply(place), length * rr(0.62, 0.8), radius * 0.68, depth - 1);
    }
  };
  grow(new THREE.Matrix4(), height * 0.26, height * 0.085, 3);
  return paint(mergeGeometries(twigs), upward(from, to, height));
}

/** A cluster of hollow-looking tube sponges. */
function tubeSponge(height: number, from: string, to: string): THREE.BufferGeometry {
  const tubes = Array.from({ length: 5 }, (_, i) => {
    const h = height * rr(0.45, 1);
    const r = height * rr(0.1, 0.14);
    const angle = (i / 5) * TAU;
    return standUp(loft({
      z: (s) => -0.05 + s * (h + 0.05),
      tuck: (s) => -h * 0.35 * smoothstep(0.93, 1, s), // hollow at the mouth
      rx: curve([[0, r * 0.75], [0.6, r], [0.88, r * 1.15], [0.94, r * 0.95], [1, r * 0.3]]),
      carve: (s, a) => 1 + 0.05 * Math.sin(a * 7 + s * 5),
      rings: 15,
      around: 13,
    }))
      .rotateZ(Math.cos(angle) * -0.28)
      .rotateX(Math.sin(angle) * 0.28)
      .translate(Math.cos(angle) * r * 1.5, 0, Math.sin(angle) * r * 1.5);
  });
  return paint(mergeGeometries(tubes), upward(from, to, height));
}

/** A five-armed starfish lying on the sand. */
function starfish(size: number, colour: string, dots: string): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(1, 60, 14).deleteAttribute('uv');
  const pos = body.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const angle = Math.atan2(pos.getZ(i), pos.getX(i));
    const flat = Math.hypot(pos.getX(i), pos.getZ(i));
    const arm = 0.34 + 0.66 * Math.pow(Math.abs(Math.cos(angle * 2.5)), 1.7);
    pos.setXYZ(i, pos.getX(i) * arm * size, pos.getY(i) * 0.2 * size * (1 - 0.55 * flat), pos.getZ(i) * arm * size);
  }
  body.computeVertexNormals();
  const a = new THREE.Color(colour);
  const b = new THREE.Color(dots);
  return paint(body, (out, p) => out.copy(a).lerp(b, 0.8 * bump(Math.sin(Math.atan2(p.z, p.x) * 2.5), 0.12) * smoothstep(0, 0.05 * size, p.y)));
}

/** A ribbed scallop shell, half open to the sand. */
function scallop(size: number, colour: string): THREE.BufferGeometry {
  const shell = new THREE.SphereGeometry(1, 48, 12, 0, TAU, 0, Math.PI / 2).deleteAttribute('uv');
  const pos = shell.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const fan = Math.atan2(x, z + 1.05);
    const rib = 1 + 0.05 * Math.cos(fan * 26);
    const pinch = 0.55 + 0.45 * smoothstep(-1, 0.1, z);
    pos.setXYZ(i, x * rib * pinch * size, pos.getY(i) * 0.4 * rib * size, z * rib * size);
  }
  shell.computeVertexNormals();
  const a = new THREE.Color(colour);
  const cream = new THREE.Color('#f0d2b6');
  return paint(shell, (out, p) => out.copy(a).lerp(cream, 0.5 + 0.5 * Math.sin((p.z / size) * 13)));
}

/** Everything that decorates the sea floor, coloured and in place. */
export function reefGeometry(): THREE.BufferGeometry {
  const put = (geometry: THREE.BufferGeometry, x: number, z: number, lift = 0): THREE.BufferGeometry =>
    geometry.rotateY(rr(0, TAU)).translate(x, sandAt(x, z) + lift, z);
  return mergeGeometries([
    put(branchingCoral(1.05, '#c2456a', '#ffa3a8'), 3.0, -3.5),
    put(branchingCoral(0.8, '#cf6a2c', '#ffc27a'), 5.6, -3.4),
    put(branchingCoral(0.95, '#b5486f', '#ff9fb4'), -2.35, -4.3),
    put(branchingCoral(1.3, '#d07a3a', '#ffd08a'), 0.9, -8.4),
    put(tubeSponge(0.8, '#6a3f91', '#c79be6'), -3.0, -2.9),
    put(tubeSponge(1.0, '#3f6fa8', '#9fd4f2'), 6.3, -4.6),
    put(starfish(0.27, '#e8683a', '#ffd9a0'), 1.35, 0.9, 0.02),
    put(starfish(0.2, '#b2487c', '#ffc4dc'), -3.3, 1.9, 0.02),
    put(scallop(0.17, '#e79a86'), -0.75, 1.5),
    put(scallop(0.12, '#c98fc0'), 2.65, 1.75),
  ]);
}
