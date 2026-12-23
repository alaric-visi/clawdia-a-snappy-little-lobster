import * as THREE from 'three';
import { smoothstep } from '../../util/math';
import type { BodyBuilder, Finish } from '../body';
import { MEMBRANE, SHELL, limbPigment, plain, shellPigment } from '../pigments';
import type { Shade } from '../../util/paint';
import { ball, bump, curve, loft, spike } from '../../util/sculpt';

export interface LegRig {
  up: THREE.Bone;
  low: THREE.Bone;
  side: number;
  ph: number;
  /** Rest rotations of the upper and lower segments. */
  upZ: number;
  lowZ: number;
}

export interface EyeRig {
  stalk: THREE.Bone;
  lid: THREE.Bone;
  side: number;
  /** Rest rotation of the stalk. */
  base: { x: number; y: number };
}

export interface JawRig {
  joint: THREE.Bone;
  side: number;
}

const UPPER = 0.38;
const LOWER = 0.46;

/** A leg segment along +y, knobbly at both joints; `bend` bows it outward. */
function legSegment(length: number, radius: number, tipRadius: number, bend: number): THREE.BufferGeometry {
  const taper = (s: number): number => radius + (tipRadius - radius) * s;
  const knuckles = (s: number): number => 0.28 * bump(s - 0.05, 0.07) + 0.22 * bump(s - 0.93, 0.06);
  return loft({
    x: (s) => bend * Math.sin(s * Math.PI * 0.9) * length,
    z: (s) => s * length,
    rx: (s) => taper(s) * (1 + knuckles(s)),
    ry: (s) => taper(s) * (1.15 + knuckles(s)),
    rings: 18,
    around: 10,
  });
}

/** Sculpted along +z (where the pigments run), then stood up along +y. */
const stand = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-Math.PI / 2);
const standing = (finish: Finish): Finish => ({
  ...finish,
  pigment: (out, p, n) => finish.pigment(out, p.set(p.x, -p.z, p.y), n.set(n.x, -n.z, n.y)),
});

/** Eight walking legs; the front two pairs end in tiny pincers, as real lobsters' do. */
export function addLegs(b: BodyBuilder, core: THREE.Bone): LegRig[] {
  const legs: LegRig[] = [];
  const upper = standing({ ...SHELL, pigment: limbPigment(UPPER), freckles: 0 });
  const lower = standing({ ...SHELL, pigment: limbPigment(LOWER, true), freckles: 0 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const hip = b.joint(core, { at: [side * 0.27, -0.27, 0.46 - i * 0.22], turn: [(1.5 - i) * 0.24, 0, 0] });
      b.add(hip, ball(0.085, 0.075, 0.075, 7), MEMBRANE);

      const upZ = -side * (Math.PI / 2 + 0.1);
      const up = b.joint(hip, { turn: [0, 0, upZ] });
      b.add(up, stand(legSegment(UPPER, 0.05, 0.038, -side * 0.05)), upper);

      const lowZ = -side * 1.25;
      const low = b.joint(up, { at: [0, UPPER, 0], turn: [0, 0, lowZ] });
      b.add(low, ball(0.045, 0.045, 0.045, 6), MEMBRANE);
      b.add(low, stand(legSegment(LOWER, 0.038, i < 2 ? 0.024 : 0.006, side * 0.09)), lower);
      if (i < 2) {
        for (const [angle, length] of [[0.18, 0.1], [-0.28, 0.08]]) {
          b.add(low, stand(spike(0.019, length, 0, 6)).rotateX(angle).translate(0, LOWER * 0.96, 0), { ...SHELL, pigment: plain('#7a2411'), freckles: 0 });
        }
      }
      legs.push({ up, low, side, ph: i * 1.1 + (side > 0 ? 0 : 0.7), upZ, lowZ });
    }
  }
  return legs;
}

const EYE = 0.112;
const GLINT: Finish = { pigment: plain('#ffffff'), roughness: 0.05, unlit: 1 };

/** Glossy eyes on stalks, each with a shell lid that can blink or scowl. */
export function addEyes(b: BodyBuilder, core: THREE.Bone): EyeRig[] {
  return [-1, 1].map((side) => {
    const base = { x: -0.24, y: side * 0.5 };
    const stalk = b.joint(core, { at: [side * 0.17, 0.26, 0.84], turn: [base.x, base.y, 0], order: 'YXZ' });
    b.add(stalk, loft({
      z: (s) => -0.03 + s * 0.17,
      rx: curve([[0, 0.05], [0.5, 0.042], [1, 0.075]]),
      carve: (s) => 1 + 0.06 * Math.cos(s * 32),
      rings: 14, around: 14,
    }), { ...SHELL, pigment: limbPigment(0.14), freckles: 0 });

    const centre = 0.19;
    b.add(stalk, ball(EYE, EYE, EYE, 16).translate(0, 0, centre), { roughness: 0.06, pigment: irisPigment(centre) });
    b.add(stalk, ball(0.031, 0.031, 0.012, 8).rotateX(-0.45).rotateY(-side * 0.32).translate(-side * 0.032, 0.046, centre + 0.097), GLINT);
    b.add(stalk, ball(0.014, 0.014, 0.008, 6).translate(side * 0.036, -0.03, centre + 0.104), GLINT);

    const lid = b.joint(stalk, { at: [0, 0, centre] });
    // A shell cup that hugs the back of the eye; swinging it forward closes the lid.
    const cup = loft({
      z: (s) => -EYE * 1.12 * Math.cos(s * 1.45),
      rx: (s) => Math.max(0.002, EYE * 1.12 * Math.sin(s * 1.45)),
      rings: 14, around: 24,
    });
    b.add(lid, cup, { ...SHELL, freckles: 0, pigment: shellPigment });
    return { stalk, lid, side, base };
  });
}

/** Near-black eye with an amber ring where it meets the stalk. */
const irisPigment = (centre: number): Shade => {
  const amber = new THREE.Color('#a8501a');
  const dark = new THREE.Color('#140907');
  return (out, p) => {
    out.copy(amber).lerp(dark, smoothstep(centre - 0.02, centre + 0.03, p.z));
  };
};

/** Jaws and the feathery mouthparts folded in front of them. */
export function addMouth(b: BodyBuilder, core: THREE.Bone): { mouth: THREE.Bone; jaws: JawRig[] } {
  const mouth = b.joint(core, { at: [0, -0.2, 0.88] });
  const dark: Finish = { pigment: plain('#96391b'), roughness: 0.4 };
  const jaws = [-1, 1].map((side) => {
    const joint = b.joint(mouth, { at: [side * 0.045, 0, 0] });
    b.add(joint, ball(0.045, 0.06, 0.04, 8), dark);
    const feeler = loft({
      x: (s) => side * (0.09 - 0.075 * s * s),
      y: curve([[0, 0.02], [0.45, -0.07], [1, -0.05]]),
      z: curve([[0, -0.06], [0.45, 0.06], [1, 0.17]]),
      rx: curve([[0, 0.05], [0.5, 0.042], [1, 0]]),
      ry: curve([[0, 0.05], [0.5, 0.036], [1, 0]]),
      rings: 16, around: 10,
    });
    b.add(joint, feeler, { ...SHELL, freckles: 0, pigment: limbPigment(0.14) });
    return { joint, side };
  });
  return { mouth, jaws };
}
