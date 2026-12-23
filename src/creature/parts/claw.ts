import * as THREE from 'three';
import { smoothstep } from '../../util/math';
import type { BodyBuilder, Finish } from '../body';
import { IVORY, MEMBRANE, SHELL, clawPigment, limbPigment, tippedPigment } from '../pigments';
import { type Curve, ball, bump, angleGap, curve, loft, spike } from '../../util/sculpt';

export interface ClawRig {
  /** Shoulder. */
  root: THREE.Bone;
  elbow: THREE.Bone;
  hand: THREE.Bone;
  /** The moving finger; 0 is shut, negative x rotation opens it. */
  dactyl: THREE.Bone;
  /** Marks the pinch point, where a snap lands. */
  tip: THREE.Object3D;
  side: number;
  /** Rest rotations of the shoulder and wrist. */
  base: { x: number; y: number; z: number };
  roll: number;
  ph: number;
}

/** What sets her two claws apart. */
interface ClawStyle {
  size: number;
  /** Half thickness and half height of the palm. */
  thickness: number;
  height: number;
  /** Teeth along each finger. */
  teeth: number;
  blunt: boolean;
}

/** A heavy claw with rounded molars, for crushing. */
const CRUSHER: ClawStyle = { size: 1.26, thickness: 0.165, height: 0.235, teeth: 5, blunt: true };
/** A slim claw with rows of sharp teeth, for cutting. */
const CUTTER: ClawStyle = { size: 1.16, thickness: 0.12, height: 0.185, teeth: 9, blunt: false };

const HAND_LENGTH = 0.74;
const DACTYL_LENGTH = 0.4;

interface Finger {
  y: Curve;
  z: Curve;
  rx: Curve;
  ry: Curve;
}

/** Palm and fixed finger in one sweep: swells from the wrist, then narrows into the lower jaw. */
function palmFinger({ thickness: t, height: h }: ClawStyle): Finger {
  return {
    y: curve([[0, 0], [0.26, 0.01], [0.45, -h * 0.13], [0.6, -h * 0.43], [0.8, -h * 0.4], [1, h * 0.1]]),
    z: (s) => s * HAND_LENGTH,
    rx: curve([[0, 0.055], [0.1, t * 0.72], [0.3, t], [0.48, t * 0.86], [0.62, t * 0.56], [0.85, t * 0.36], [1, 0.006]]),
    ry: curve([[0, 0.06], [0.1, h * 0.7], [0.3, h], [0.46, h * 0.78], [0.6, h * 0.38], [0.82, h * 0.25], [1, 0.006]]),
  };
}

/** The moving finger, arched so its tip meets the fixed one. */
function movingFinger({ thickness: t, height: h }: ClawStyle): Finger {
  return {
    y: curve([[0, 0], [0.4, h * 0.2], [0.75, h * 0.1], [1, -h * 0.28]]),
    z: (s) => -0.03 + s * DACTYL_LENGTH,
    rx: curve([[0, t * 0.3], [0.12, t * 0.6], [0.5, t * 0.45], [0.85, t * 0.28], [1, 0.006]]),
    ry: curve([[0, h * 0.2], [0.12, h * 0.38], [0.5, h * 0.29], [0.85, h * 0.18], [1, 0.006]]),
  };
}

/** Teeth along a finger's inner edge; `facing` is 1 for up (fixed finger) and -1 for down. */
function addTeeth(b: BodyBuilder, joint: THREE.Bone, finger: Finger, style: ClawStyle, facing: number, from: number, to: number): void {
  for (let i = 0; i < style.teeth; i++) {
    const s = from + ((to - from) * (i + 0.5)) / style.teeth;
    const y = finger.y(s) + facing * finger.ry(s) * 0.86;
    if (style.blunt) {
      const r = 0.036 - 0.0045 * i;
      b.add(joint, ball(r * 0.85, r, r, 6).translate(0, y, finger.z(s)), IVORY);
    } else {
      const length = i % 3 === 1 ? 0.056 : 0.036;
      b.add(joint, spike(0.015, length, 0, 6).rotateX((-facing * Math.PI) / 2).translate(0, y, finger.z(s)), IVORY);
    }
  }
}

const seamed = (s: number, angle: number): number =>
  1 + 0.035 * bump(angleGap(angle, Math.PI / 2), 0.16) + 0.03 * bump(angleGap(angle, -Math.PI / 2), 0.16) - 0.03 * bump(s - 0.09, 0.02);

const CLAW: Finish = { pigment: clawPigment, roughness: 0.36, freckles: 0.9 };

/** One three-part arm and its pincer. `side` is -1 for her right-hand side on screen, 1 for the other. */
export function addClaw(b: BodyBuilder, core: THREE.Bone, side: number): ClawRig {
  const style = side > 0 ? CRUSHER : CUTTER;
  const base = { x: 0.1, y: side * 0.74, z: side * 0.16 };
  const root = b.joint(core, {
    at: [side * 0.33, -0.13, 0.58], turn: [base.x, base.y, base.z], order: 'YXZ', scale: style.size,
  });
  const thorn = (joint: THREE.Bone, x: number, y: number, z: number, pitch: number, yaw: number, size: number): void => {
    const g = spike(0.024 * size, 0.085 * size, 0.01, 7).rotateX(pitch).rotateY(yaw * Math.sign(x)).translate(x, y, z);
    b.add(joint, g, { ...IVORY, pigment: tippedPigment(z - 0.05, z + 0.07) });
  };

  // ── upper arm
  b.add(root, loft({
    z: (s) => -0.04 + s * 0.3,
    rx: curve([[0, 0.05], [0.12, 0.062], [0.75, 0.088], [0.93, 0.098], [1, 0.05]]),
    ry: curve([[0, 0.055], [0.12, 0.07], [0.75, 0.1], [0.93, 0.112], [1, 0.055]]),
    carve: seamed, rings: 16, around: 18,
  }), { ...SHELL, pigment: limbPigment(0.27), freckles: 0.5 });
  thorn(root, side * 0.06, 0.07, 0.19, -0.7, 0.4, 0.9);

  // ── wrist block
  const elbow = b.joint(root, { at: [0, 0, 0.27], turn: [0, -side * 0.3, 0] });
  b.add(elbow, ball(0.06, 0.066, 0.06, 7), MEMBRANE);
  b.add(elbow, loft({
    z: (s) => 0.01 + s * 0.2,
    rx: curve([[0, 0.045], [0.25, 0.098], [0.7, 0.115], [0.92, 0.1], [1, 0.05]]),
    ry: curve([[0, 0.05], [0.25, 0.112], [0.7, 0.13], [0.92, 0.112], [1, 0.055]]),
    carve: seamed, rings: 16, around: 22,
  }), CLAW);
  thorn(elbow, -side * 0.08, 0.06, 0.13, -0.5, 0.7, 1.1);
  thorn(elbow, side * 0.05, 0.11, 0.12, -0.9, 0.2, 1);

  // ── hand: rolled so the pincer opens up and inward
  const roll = side * 0.3;
  const hand = b.joint(elbow, { at: [0, 0, 0.2], turn: [0, -side * 0.2, roll], order: 'YXZ' });
  b.add(hand, ball(0.058, 0.064, 0.055, 7), MEMBRANE);
  const palm = palmFinger(style);
  b.add(hand, loft({ ...palm, upright: true, carve: seamed, rings: 40, around: 28 }), { ...CLAW, pigment: tippedPigment(0.56, 0.72) });
  addTeeth(b, hand, palm, style, 1, 0.62, 0.93);
  for (let i = 0; i < 4; i++) {
    const s = 0.14 + i * 0.09;
    thorn(hand, -side * 0.03, palm.ry(s) * 0.92 + palm.y(s), palm.z(s), -1.0, 0.35, 1 - i * 0.12);
  }

  // ── moving finger
  const dactyl = b.joint(hand, { at: [0, style.height * 0.42, 0.35] });
  const finger = movingFinger(style);
  b.add(dactyl, ball(style.thickness * 0.62, style.height * 0.34, 0.06, 7), MEMBRANE);
  b.add(dactyl, loft({ ...finger, carve: seamed, rings: 22, around: 18 }), { ...CLAW, pigment: tippedPigment(0.22, 0.36) });
  addTeeth(b, dactyl, finger, style, -1, 0.36, 0.9);

  const tip = new THREE.Object3D();
  tip.position.set(0, style.height * 0.12, HAND_LENGTH * 0.96);
  hand.add(tip);
  return { root, elbow, hand, dactyl, tip, side, base, roll, ph: side > 0 ? 0 : 1.3 };
}

/** How far the pincer swings when fully open, in radians. */
const FULL_GAPE = 1.15;

/** Converts openness (0 shut, 1 wide) to the moving finger's rotation. */
export const gapeAngle = (open: number): number => -FULL_GAPE * open * (0.75 + 0.25 * smoothstep(0, 1, open));
