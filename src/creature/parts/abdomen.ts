import type * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../util/math';
import type { BodyBuilder, Finish } from '../body';
import { CREAM, MEMBRANE, SHELL, finPigment, shellColour } from '../pigments';
import { angleGap, ball, bump, curve, loft } from '../../util/sculpt';

const SEGMENTS = 6;
const PITCH = 0.18;
/** Angles of the pointed flaps that hang down each flank. */
const FLAPS = [-0.5, Math.PI + 0.5];

export interface TailBlade {
  joint: THREE.Bone;
  side: number;
  /** Rest angle about the vertical axis. */
  spread: number;
}

export interface Swimmeret {
  joint: THREE.Bone;
  ph: number;
}

export interface AbdomenRig {
  /** A chain from the carapace to the tail, so bending each a little curls the whole tail. */
  segments: THREE.Bone[];
  tail: THREE.Bone;
  /** Tail fan blades, which spread apart. */
  blades: TailBlade[];
  /** Small paddles under the tail, which beat in sequence. */
  swimmerets: Swimmeret[];
}

/** One armour plate: flared toward the back, with a rolled lip and pointed flaps. */
function plate(width: number, height: number): THREE.BufferGeometry {
  return loft({
    z: (s) => 0.075 - s * 0.32,
    tuck: (s) => 0.09 * smoothstep(0.93, 1, s), // the back edge folds under, over the next plate
    rx: curve([[0, width * 0.86], [0.55, width], [0.88, width * 1.03], [0.95, width * 0.98], [1, width * 0.78]]),
    ry: curve([[0, height * 0.86], [0.55, height], [0.88, height * 1.04], [0.95, height * 0.98], [1, height * 0.78]]),
    carve: (s, angle) => {
      const up = Math.sin(angle);
      const underside = lerp(0.62, 1, smoothstep(-0.75, -0.3, up));
      const flap = FLAPS.reduce((sum, at) => sum + bump(angleGap(angle, at), 0.2), 0) * 0.2 * smoothstep(0.1, 0.75, s);
      const furrow = -0.028 * bump(s - 0.5, 0.035) * smoothstep(-0.2, 0.2, up);
      const lip = 0.022 * bump(s - 0.9, 0.04);
      const keel = 0.02 * bump(angleGap(angle, Math.PI / 2), 0.12);
      return (underside + flap) * (1 + furrow + lip + keel);
    },
    rings: 24,
    around: 40,
  });
}

const plateFinish: Finish = {
  ...SHELL,
  pigment: (out, p, n) => {
    const s = (0.075 - p.z) / 0.32;
    shellColour(out, n.y * 0.7 + clamp(p.y / 0.4, -1, 1) * 0.3);
    out.multiplyScalar(1 - 0.4 * bump(s - 0.5, 0.05) - 0.35 * smoothstep(0.4, 0.1, s));
    out.lerp(CREAM, 0.6 * smoothstep(0.84, 0.9, s) * smoothstep(-0.8, 0.2, n.y));
  },
};

/** A ribbed, rounded fan blade reaching back along -z. */
function blade(length: number, width: number, rings: number, around: number): THREE.BufferGeometry {
  return loft({
    y: (s) => -0.05 * s * s,
    z: (s) => -s * length,
    rx: curve([[0, width * 0.22], [0.3, width * 0.62], [0.72, width], [0.92, width * 0.8], [1, width * 0.3]]),
    ry: curve([[0, 0.04], [0.3, 0.028], [0.85, 0.016], [1, 0.006]]),
    carve: (s, angle) => 1 + (0.42 * Math.cos(Math.cos(angle) * 17) + 0.5 * bump(Math.cos(angle), 0.1)) * Math.abs(Math.sin(angle)) * smoothstep(0.05, 0.3, s),
    rings,
    around,
  });
}

/** Six overlapping plates, the paddles beneath them and the tail fan. */
export function addAbdomen(b: BodyBuilder, core: THREE.Bone): AbdomenRig {
  const segments: THREE.Bone[] = [];
  const swimmerets: Swimmeret[] = [];
  let parent = core;
  for (let i = 0; i < SEGMENTS; i++) {
    const t = i / (SEGMENTS - 1);
    const width = lerp(0.47, 0.3, t);
    const height = lerp(0.41, 0.25, t);
    const joint = b.joint(parent, { at: i === 0 ? [0, -0.01, -0.42] : [0, -0.012, -PITCH] });
    b.add(joint, plate(width, height), plateFinish);
    b.add(joint, ball(width * 0.86, height * 0.72, 0.16, 8), MEMBRANE);
    if (i > 0 && i < SEGMENTS - 1) {
      for (const side of [-1, 1]) {
        const paddle = b.joint(joint, { at: [side * width * 0.42, -height * 0.55, -0.05], turn: [-0.95, 0, side * 0.22] });
        const length = lerp(0.26, 0.17, t);
        b.add(paddle, blade(length, 0.062, 8, 16), { pigment: finPigment(length), roughness: 0.55, thin: 1 });
        swimmerets.push({ joint: paddle, ph: i * 0.9 });
      }
    }
    segments.push(joint);
    parent = joint;
  }

  const tail = b.joint(parent, { at: [0, 0.01, -0.17] });
  const blades: TailBlade[] = [];
  // Outer blades sit a little lower and droop, so the fan reads from the side too.
  for (const [side, spread, length, width, droop] of [
    [0, 0, 0.56, 0.15, 0], [-1, 0.42, 0.6, 0.165, 0.25], [1, 0.42, 0.6, 0.165, 0.25], [-1, 0.9, 0.58, 0.175, 0.6], [1, 0.9, 0.58, 0.175, 0.6],
  ]) {
    const joint = b.joint(tail, {
      at: [side * (0.04 + spread * 0.09), -0.012 - spread * 0.03, 0.02],
      turn: [0.1, -side * spread, side * droop],
      order: 'YXZ',
    });
    b.add(joint, blade(length, width, 14, 36), { pigment: finPigment(length), roughness: 0.45, freckles: 0.6, thin: 0.8 });
    blades.push({ joint, side, spread });
  }
  return { segments, tail, blades, swimmerets };
}
