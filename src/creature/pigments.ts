import * as THREE from 'three';
import { clamp, smoothstep } from '../util/math';
import type { Shade } from '../util/paint';
import type { Finish } from './body';

/** Shell colour from the back of the body (0) round to the belly (1). */
const BACK_TO_BELLY: [number, THREE.Color][] = (
  [
    [0, '#7c1b0d'], [0.2, '#9c2a10'], [0.36, '#c4421a'], [0.5, '#e0662b'],
    [0.64, '#ee9a58'], [0.8, '#f6c990'], [1, '#fce2bb'],
  ] as const
).map(([at, colour]) => [at, new THREE.Color(colour)]);

export const CREAM = new THREE.Color('#ffe3b4');
const TIP = new THREE.Color('#ffc98a');
const EMBER = new THREE.Color('#f07a35');
const DEEP = new THREE.Color('#5a1409');
const LIMB = new THREE.Color('#cf4a22');
const LIMB_PALE = new THREE.Color('#f2a566');

/** Shell pigment for a surface facing `up` (1 = straight up, -1 = straight down). */
export function shellColour(out: THREE.Color, up: number): THREE.Color {
  const v = Math.acos(clamp(up, -1, 1)) / Math.PI;
  let i = 0;
  while (i < BACK_TO_BELLY.length - 2 && v > BACK_TO_BELLY[i + 1][0]) i++;
  const [a, from] = BACK_TO_BELLY[i];
  const [b, to] = BACK_TO_BELLY[i + 1];
  return out.copy(from).lerp(to, (v - a) / (b - a));
}

export const shellPigment: Shade = (out, _p, n) => {
  shellColour(out, n.y);
};

/** Shell of the claws: redder than the body, even on its sides. */
export const clawPigment: Shade = (out, _p, n) => {
  shellColour(out, n.y * 0.7 + 0.15);
};

/** Claw shell that pales to cream toward a tip along +z, between `from` and `to`. */
export const tippedPigment = (from: number, to: number): Shade => (out, p, n) => {
  clawPigment(out, p, n);
  out.lerp(TIP, smoothstep(from, to, p.z) * 0.75);
};

/** Banded limb: pale at both joints, dark at the very tip if `darkTip`. */
export const limbPigment = (length: number, darkTip = false): Shade => (out, p, n) => {
  const s = clamp(p.z / length, 0, 1);
  const joint = Math.max(smoothstep(0.16, 0, s), darkTip ? 0 : smoothstep(0.86, 1, s));
  out.copy(LIMB).lerp(LIMB_PALE, joint * 0.8 + clamp(-n.y, 0, 1) * 0.35);
  if (darkTip) out.lerp(DEEP, smoothstep(0.7, 1, s) * 0.85);
};

/** One flat colour. */
export const plain = (colour: string): Shade => {
  const fixed = new THREE.Color(colour);
  return (out) => {
    out.copy(fixed);
  };
};

/** Fan blades: deep red at the root, glowing orange outward, cream along the fringe. */
export const finPigment = (length: number): Shade => (out, p) => {
  const s = clamp(-p.z / length, 0, 1);
  out.copy(DEEP).lerp(LIMB, smoothstep(0, 0.35, s)).lerp(EMBER, smoothstep(0.35, 0.85, s)).lerp(CREAM, smoothstep(0.86, 0.97, s) * 0.85);
};

export const SHELL: Finish = { pigment: shellPigment, roughness: 0.48, freckles: 1 };
export const IVORY: Finish = { pigment: plain('#fff0d2'), roughness: 0.62 };
export const MEMBRANE: Finish = { pigment: plain('#f0a870'), roughness: 0.6 };
