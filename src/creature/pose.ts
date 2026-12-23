import { MOTION } from '../util/env';
import { clamp, damp, lerp, smoothstep } from '../util/math';
import type { ClawdiaRig } from './model';
import { type ClawRig, gapeAngle } from './parts/claw';
import type { ClawSnap } from './snap';

/** Her size in the tank. */
const SCALE = 0.78;

/** What she is doing this frame; Poser turns it into joint angles. */
export interface Mood {
  /** Swimming speed. */
  speed: number;
  /** Guard pose: 0 relaxed, 1 reared up. May overshoot. */
  alert: number;
  /** Seconds of happy wiggling left. */
  happy: number;
  /** Mandibles closing on food and opening for it, each fading from 1 to 0. */
  chomp: number;
  gape: number;
  /** One per claw, in the rig's order. */
  snaps: readonly ClawSnap[];
  /** Where she is looking, relative to straight ahead, in radians. */
  gazeYaw: number;
  gazePitch: number;
}

/** Animates Clawdia's rig: breathing, paddling, curling, blinking and, above all, her claws. */
export class Poser {
  private readonly rig: ClawdiaRig;
  private legPh = 0;
  private tailPh = 0;
  private gazeYaw = 0;
  private gazePitch = 0;
  private blinkIn = 2.5;
  /** Shock from a snap running through her body: a damped spring. */
  private recoil = 0;
  private recoilV = 0;

  constructor(rig: ClawdiaRig) {
    this.rig = rig;
  }

  /** Jolts her whole body, as a landed snap does. */
  jolt(strength: number): void {
    this.recoilV += 7 * strength;
    this.rig.antennae.jolt(strength);
  }

  update(dt: number, t: number, mood: Mood): void {
    const guard = clamp(mood.alert, 0, 1);
    const wiggle = smoothstep(0, 0.3, mood.happy);
    this.recoilV += (-260 * this.recoil - 17 * this.recoilV) * dt;
    this.recoil += this.recoilV * dt;

    this.poseBody(t, guard, wiggle);
    this.rig.claws.forEach((claw, i) => this.poseClaw(claw, mood.snaps[i], t, guard, wiggle));
    this.poseLegs(dt, mood.speed, guard);
    this.poseTail(dt, mood.speed, guard);
    this.poseEyes(dt, t, mood, guard);
    this.poseJaws(mood);
    this.rig.antennae.update(dt, t, guard);
  }

  private poseBody(t: number, guard: number, wiggle: number): void {
    const { core, bob } = this.rig;
    core.rotation.x = -0.26 * guard + Math.sin(t * 1.1) * 0.015 - this.recoil * 0.45;
    core.position.y = 0.05 * guard;
    core.position.z = -this.recoil * 0.5;
    core.scale.setScalar(SCALE * (1 + 0.05 * guard));
    bob.position.y = Math.sin(t * 1.7) * 0.055 * MOTION + wiggle * Math.sin(t * 18) * 0.03;
    bob.rotation.x = Math.sin(t * 1.3 + 1) * 0.03;
    bob.rotation.z = Math.sin(t * 1.1) * 0.035 + wiggle * Math.sin(t * 15) * 0.05;
  }

  private poseClaw(claw: ClawRig, snap: ClawSnap, t: number, guard: number, wiggle: number): void {
    const { side, base } = claw;
    const { open, thrust, hold } = snap.pose;
    const back = Math.max(0, -thrust);
    const punch = thrust + back;
    const idle = Math.sin(t * 2 + claw.ph) * 0.04 + wiggle * Math.sin(t * 16) * 0.16;

    // Raised and spread on guard; a snap draws the arm out and back, then drives it in and forward.
    claw.root.rotation.x = base.x - 0.3 * guard + idle - back * 0.35 + punch * 0.12;
    claw.root.rotation.y = base.y + side * (0.5 * guard + back * 0.35 - punch * 0.3);
    claw.root.rotation.z = base.z + side * 0.18 * guard;
    claw.elbow.rotation.y = side * (-0.3 - 0.6 * guard - back * 0.4 + punch * 0.6);
    claw.elbow.rotation.x = -0.35 * guard;
    claw.hand.rotation.x = -0.2 * guard - back * 0.35 + punch * 0.22;
    claw.hand.rotation.z = claw.roll - side * 0.4 * guard;

    // Between snaps the pincers breathe, and gape in warning while she is on guard.
    const rest = 0.1 + 0.05 * Math.sin(t * 1.4 + claw.ph) + 0.55 * guard;
    // Straining at full gape just before the strike.
    const strain = back * 0.1 * Math.sin(t * 90);
    claw.dactyl.rotation.x = gapeAngle(Math.max(0, lerp(rest, open + strain, hold)));
  }

  private poseLegs(dt: number, speed: number, guard: number): void {
    this.legPh += dt * (5 + speed * 8 + guard * 6);
    const amp = 0.1 + Math.min(speed, 1.2) * 0.1;
    for (const leg of this.rig.legs) {
      leg.up.rotation.z = leg.upZ + Math.sin(this.legPh + leg.ph) * amp - leg.side * this.recoil * 0.8;
      leg.low.rotation.z = leg.lowZ + Math.sin(this.legPh + leg.ph + 1.1) * (amp * 1.8);
    }
  }

  /** Tail ripples as she swims, curls under on guard, flicks and fans out when a snap lands. */
  private poseTail(dt: number, speed: number, guard: number): void {
    const { segments, tail, blades, swimmerets } = this.rig.abdomen;
    this.tailPh += dt * (2.5 + speed * 6 + guard * 8);
    segments.forEach((segment, i) => {
      segment.rotation.x = -0.035 - 0.07 * guard - this.recoil * 0.35 + Math.sin(this.tailPh - i * 0.5) * (0.02 + speed * 0.012);
    });
    tail.rotation.x = 0.12 - 0.1 * guard + Math.sin(this.tailPh) * (0.06 + speed * 0.06);
    const fan = 0.82 + 0.3 * guard + clamp(this.recoil * 2.2, -0.2, 0.5) + 0.05 * Math.sin(this.tailPh * 0.5);
    for (const blade of blades) blade.joint.rotation.y = -blade.side * blade.spread * fan;
    for (const paddle of swimmerets) {
      paddle.joint.rotation.x = -0.95 + 0.4 * Math.sin(this.tailPh * 1.6 - paddle.ph);
    }
  }

  private poseEyes(dt: number, t: number, mood: Mood, guard: number): void {
    this.gazeYaw = damp(this.gazeYaw, mood.gazeYaw, 7, dt);
    this.gazePitch = damp(this.gazePitch, mood.gazePitch, 7, dt);
    this.blinkIn -= dt;
    if (this.blinkIn < -0.18) this.blinkIn = 2 + 2.5 * (1 + Math.sin(t * 12.9));
    const blink = this.blinkIn < 0 ? Math.sin((-this.blinkIn / 0.18) * Math.PI) : 0;
    const wince = clamp(this.recoil * 3, 0, 0.6);
    for (const { stalk, lid, side, base } of this.rig.eyes) {
      stalk.rotation.x = base.x + this.gazePitch - 0.1 * guard;
      stalk.rotation.y = base.y + this.gazeYaw - side * 0.12 * guard;
      lid.rotation.x = 0.55 + 0.5 * guard + wince + blink * (1.7 - 0.5 * guard);
      lid.rotation.z = side * 0.4 * guard;
    }
  }

  private poseJaws({ chomp, gape }: Mood): void {
    const opening = Math.sin(gape * Math.PI);
    const closing = Math.sin(chomp * Math.PI);
    for (const { joint, side } of this.rig.jaws) {
      joint.position.x = side * (0.045 + opening * 0.055 + closing * 0.02);
      joint.rotation.z = side * (opening * 0.5 + closing * 0.3);
      joint.scale.y = 1 + closing * 0.2;
    }
  }
}
