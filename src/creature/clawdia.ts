import * as THREE from 'three';
import { MOTION } from '../util/env';
import { clamp, damp, dampAngle, smoothstep, wrapAngle } from '../util/math';
import { rand, rr } from '../util/random';
import type { View } from '../view';
import type { Bubbles } from '../world/bubbles';
import type { FoodFlakes } from '../world/food';
import { sandAt } from '../world/terrain';
import type { ClawdiaRig } from './model';

const toTarget = new THREE.Vector3();
const offset = new THREE.Vector3();
const hitSphere = new THREE.Sphere();

/**
 * Clawdia's brain: she wanders the tank, chases food, rears up into a guard
 * pose when snapped at, and blows the odd bubble. Each frame she poses her rig.
 */
export class Clawdia {
  /** World position of her body. */
  readonly position: THREE.Vector3;
  /** World position of her mouth, updated each frame. */
  readonly mouthWorld = new THREE.Vector3();

  private readonly rig: ClawdiaRig;
  private readonly view: View;
  private readonly food: FoodFlakes;
  private readonly bubbles: Bubbles;

  private readonly velocity = new THREE.Vector3(0.5, 0, 0);
  private readonly target = new THREE.Vector3(0, 0.2, 0.2);
  private readonly forward = new THREE.Vector3();
  private wanderT = 5;
  private yaw = Math.PI / 2;
  private pitch = 0;
  private roll = 0;
  /** Swimming in from off-screen at the start. */
  private intro = true;
  private guardingNow = false;

  // Guard pose: a spring from 0 (relaxed) to 1 (reared up, claws open).
  private alert = 0;
  private alertV = 0;
  private alertTarget = 0;
  private alertHold = 0;
  /** Seconds of puffing bubbles as she relaxes from the guard pose. */
  private deflate = 0;

  private snapT = 0;
  private happy = 0;
  private chomp = 0;
  private gape = 0;
  private bubbleIn = 3;
  private legPh = 0;
  private tailPh = 0;

  constructor(rig: ClawdiaRig, view: View, food: FoodFlakes, bubbles: Bubbles) {
    this.rig = rig;
    this.view = view;
    this.food = food;
    this.bubbles = bubbles;
    this.position = new THREE.Vector3(-(view.bounds.x + 3.5), 0.5, -0.6);
  }

  /** True while she is (or is about to be) in the guard pose; she ignores food then. */
  get guarding(): boolean {
    return this.guardingNow;
  }

  /** Snaps her claws and rears up; snapping again while up makes her bounce higher. */
  snap(): void {
    this.snapT = 1;
    if (this.alertTarget === 1) {
      // double snap
      this.alertV += 3.0;
      this.alertHold = Math.max(this.alertHold, 1.8);
      return;
    }
    this.alertTarget = 1;
    this.alertHold = 2.6;
    this.alertV += 1.6;
  }

  /** She just ate a flake: chomp, wiggle and burp a few bubbles. */
  eat(): void {
    this.chomp = 1;
    this.gape = 1;
    this.happy = 1.1;
    this.snapT = Math.max(this.snapT, 0.55);
    for (let k = 0; k < 4; k++) {
      toTarget.copy(this.mouthWorld).add(offset.set(rr(-0.08, 0.08), rr(0, 0.1), rr(-0.05, 0.05)));
      this.bubbles.spawn(toTarget, rr(0.03, 0.06), rr(-0.1, 0.1), 0.25, rr(-0.1, 0.1));
    }
  }

  /** Whether `ray` touches her (a generous sphere around the carapace). */
  hitTest(ray: THREE.Ray): boolean {
    this.rig.carapace.getWorldPosition(hitSphere.center);
    hitSphere.radius = 1.05;
    return ray.intersectsSphere(hitSphere);
  }

  /**
   * Advances her by `dt` seconds. `pointer` is where someone is pointing into
   * the tank (at her depth), or null when nobody is; she glances toward it.
   */
  update(dt: number, t: number, pointer: THREE.Vector3 | null): void {
    const { rig, view, position: pos, velocity: vel, target } = this;
    const bounds = view.bounds;

    // ── where does Clawdia want to go?
    const guarding = this.alert > 0.35 || this.alertTarget > 0.5;
    this.guardingNow = guarding;
    const food = guarding ? null : this.food.nearest(this.mouthWorld);
    let maxSpeed = 0.65 * MOTION;
    let response = 1.5;
    if (this.intro) {
      maxSpeed = 1.1;
      if (pos.x > -bounds.x) this.intro = false;
    }
    if (food) {
      target.copy(food).sub(toTarget.subVectors(this.mouthWorld, pos)); // bring the mouth, not the middle
      maxSpeed = 1.8;
      response = 3.2;
    } else if (guarding) {
      target.set(
        clamp(pos.x, -bounds.x * 0.5, bounds.x * 0.5),
        clamp(pos.y + 0.1, bounds.yMin + 0.5, view.top - 2.1),
        clamp(pos.z, -0.8, 0.2),
      );
      maxSpeed = 0.35;
      response = 1.2;
    } else {
      this.wanderT -= dt;
      if (!this.intro && (this.wanderT <= 0 || pos.distanceTo(target) < 0.3)) this.pickWander();
    }
    toTarget.subVectors(target, pos);
    const dist = toTarget.length();
    toTarget.multiplyScalar(dist > 1e-4 ? Math.min(maxSpeed, dist * 1.2) / dist : 0);
    vel.lerp(toTarget, 1 - Math.exp(-response * dt));
    pos.addScaledVector(vel, dt);

    const floorY = sandAt(pos.x, pos.z) + (food ? 0.85 : 1.05) + Math.max(0, this.alert) * 0.28;
    const roomX = Math.max(view.halfWidth - 1.35, 0);
    pos.x = clamp(pos.x, this.intro ? -bounds.x - 8 : -roomX, roomX);
    pos.y = clamp(pos.y, floorY, Math.max(floorY, Math.min(food ? view.top - 0.9 : bounds.yMax, view.top - 0.95)));
    pos.z = clamp(pos.z, bounds.zMin, bounds.zMax);

    // ── heading: travel direction, biased toward the viewer when idle
    const speed = vel.length();
    let hx: number;
    let hz: number;
    if (food) {
      hx = food.x - pos.x;
      hz = food.z - pos.z;
      const l = Math.hypot(hx, hz);
      if (l > 1e-3) {
        hx /= l;
        hz /= l;
      } else {
        hx = 0;
        hz = 1;
      }
      hz += 0.12;
    } else {
      hx = vel.x * 1.6;
      hz = vel.z * 1.6 + 0.55;
      // glance toward wherever someone is pointing
      if (pointer) hx += clamp(pointer.x - pos.x, -2, 2) * 0.18;
    }
    const prevYaw = this.yaw;
    this.yaw = dampAngle(this.yaw, Math.atan2(hx, hz), food ? 5 : 2.4, dt);
    const yawRate = wrapAngle(this.yaw - prevYaw) / Math.max(dt, 1e-3);
    let pitchTarget = clamp(-vel.y * 0.55, -0.45, 0.45);
    if (food) {
      const dy = food.y - pos.y;
      const hd = Math.hypot(food.x - pos.x, food.z - pos.z);
      pitchTarget = clamp(-Math.atan2(dy, Math.max(hd, 0.35)) * 0.9, -0.8, 0.8);
    }
    this.pitch = damp(this.pitch, pitchTarget, 3.2, dt);
    this.roll = damp(this.roll, clamp(-yawRate * 0.2, -0.38, 0.38), 3, dt);
    rig.root.position.copy(pos);
    rig.root.rotation.set(this.pitch, this.yaw, this.roll);

    // ── guard spring (bouncy up, softer down)
    if (this.alertHold > 0) {
      this.alertHold -= dt;
      if (this.alertHold <= 0) {
        this.alertTarget = 0;
        this.deflate = 1.4;
      }
    }
    const rising = this.alertTarget > 0.5;
    const K = rising ? 78 : 26;
    const C = rising ? 7.5 : 9;
    this.alertV += (K * (this.alertTarget - this.alert) - C * this.alertV) * dt;
    this.alert += this.alertV * dt;
    const P01 = clamp(this.alert, 0, 1);
    this.snapT = Math.max(0, this.snapT - dt * 2.2);

    // rear up and puff the carapace a touch
    rig.core.rotation.x = -0.26 * P01 + Math.sin(t * 1.1) * 0.015;
    rig.core.position.y = 0.05 * P01;
    rig.core.scale.setScalar(0.78 * (1 + 0.05 * P01));

    // ── claws
    const snapWave = this.snapT > 0 ? (0.5 + 0.5 * Math.sin(this.snapT * 26)) * this.snapT : 0;
    const happyK = smoothstep(0, 0.3, this.happy);
    for (const c of rig.claws) {
      c.root.rotation.x = c.base.x - 0.5 * P01 + Math.sin(t * 2 + c.ph) * 0.04 + happyK * Math.sin(t * 16) * 0.16;
      c.root.rotation.y = c.base.y + c.side * 0.26 * P01;
      c.root.rotation.z = c.base.z + c.side * 0.18 * P01;
      const open = clamp(P01 * 0.55 + snapWave * 0.85, 0, 1);
      c.dactyl.rotation.x = -open * 0.75;
    }

    // ── legs paddle, faster when moving
    this.legPh += dt * (5 + speed * 8 + P01 * 6);
    for (const L of rig.legs) {
      const amp = 0.1 + Math.min(speed, 1.2) * 0.1;
      L.up.rotation.z = L.upZ + Math.sin(this.legPh + L.ph) * amp;
      L.low.rotation.z = L.lowZ + Math.sin(this.legPh + L.ph + 1.1) * (amp * 1.8);
    }

    // ── tail fan flicks, curls under when guarding
    this.tailPh += dt * (2.5 + speed * 6 + P01 * 8);
    rig.tail.rotation.x = 0.22 * P01 + Math.sin(this.tailPh) * (0.06 + speed * 0.08);
    for (let i = 0; i < rig.abdomen.length; i++) {
      rig.abdomen[i].rotation.x = Math.sin(this.tailPh - i * 0.5) * 0.04;
    }

    rig.bob.position.y = Math.sin(t * 1.7) * 0.055 * MOTION + happyK * Math.sin(t * 18) * 0.03;
    rig.bob.rotation.x = Math.sin(t * 1.3 + 1) * 0.03;
    rig.bob.rotation.z = Math.sin(t * 1.1) * 0.035 + happyK * Math.sin(t * 15) * 0.05;

    rig.root.updateMatrixWorld(true);
    rig.mouth.getWorldPosition(this.mouthWorld);
    this.forward.set(0, 0, 1).applyQuaternion(rig.root.quaternion);
    const fwd = this.forward;

    rig.antennae.update(t, P01);

    // ── mandibles
    this.chomp = Math.max(0, this.chomp - dt * 3.5);
    this.gape = Math.max(0, this.gape - dt * 4.5);
    const gp = Math.sin(this.gape * Math.PI);
    const ch = Math.sin(this.chomp * Math.PI);
    for (const j of rig.jaws) {
      j.mesh.position.x = j.side * (0.045 + gp * 0.055 + ch * 0.02);
      j.mesh.rotation.z = j.side * (gp * 0.5 + ch * 0.3);
      j.mesh.scale.y = 0.085 * (1 + ch * 0.2);
    }
    this.happy = Math.max(0, this.happy - dt);

    // ── bubbles from the mouth
    this.bubbleIn -= dt;
    if (this.bubbleIn <= 0 && !guarding) {
      this.bubbleIn = rr(2.5, 6.5);
      const n = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < n; i++) {
        toTarget
          .copy(this.mouthWorld)
          .addScaledVector(fwd, 0.05 + i * 0.05)
          .add(offset.set(rr(-0.03, 0.03), i * 0.09, rr(-0.03, 0.03)));
        this.bubbles.spawn(toTarget, rr(0.04, 0.085), fwd.x * 0.3, 0.15, fwd.z * 0.3);
      }
    }
    if (this.deflate > 0) {
      this.deflate -= dt;
      if (rand() < 36 * smoothstep(0, 0.4, this.deflate) * dt) {
        toTarget.copy(this.mouthWorld).add(offset.set(rr(-0.04, 0.04), rr(-0.04, 0.04), rr(-0.04, 0.04)));
        this.bubbles.spawn(toTarget, rr(0.035, 0.1), fwd.x * 0.9, 0.2, fwd.z * 0.9);
      }
    }
  }

  private pickWander(): void {
    const b = this.view.bounds;
    this.wanderT = rr(3.5, 7);
    this.target.set(
      rr(-b.x, b.x) * 0.9,
      rr(b.yMin + 0.2, Math.min(b.yMax, 1.3)),
      rr(b.zMin * 0.7, b.zMax * 0.8),
    );
  }
}
