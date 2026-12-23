import * as THREE from 'three';
import { MOTION } from '../util/env';
import { clamp, damp, dampAngle, smoothstep, wrapAngle } from '../util/math';
import { rand, rr } from '../util/random';
import type { View } from '../view';
import type { Bubbles } from '../world/bubbles';
import type { FoodFlakes } from '../world/food';
import type { SnapEffects } from '../world/snapEffects';
import { sandAt } from '../world/terrain';
import type { ClawdiaRig } from './model';
import { type Mood, Poser } from './pose';
import { ClawSnap, ONE_TWO } from './snap';

const tmp = new THREE.Vector3();
const offset = new THREE.Vector3();
const hitSphere = new THREE.Sphere();

/** The parts of the tank Clawdia lives in and acts on. */
export interface Habitat {
  view: View;
  food: FoodFlakes;
  bubbles: Bubbles;
  effects: SnapEffects;
}

/**
 * Clawdia's brain: she wanders the tank, chases food, rears up into a guard
 * pose when snapped at, and blows the odd bubble. Poser turns that into movement.
 */
export class Clawdia {
  /** World position of her body. */
  readonly position: THREE.Vector3;
  /** World position of her mouth, updated each frame. */
  readonly mouthWorld = new THREE.Vector3();

  private readonly rig: ClawdiaRig;
  private readonly habitat: Habitat;
  private readonly poser: Poser;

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
  /** Which way she turns side-on while on guard: 1 right, -1 left. */
  private guardSide = 1;

  // Guard pose: a spring from 0 (relaxed) to 1 (reared up, claws open).
  private alertV = 0;
  private alertTarget = 0;
  private alertHold = 0;
  /** Seconds of puffing bubbles as she relaxes from the guard pose. */
  private deflate = 0;
  private bubbleIn = 3;

  private readonly snaps = [new ClawSnap(), new ClawSnap()] as const;
  private readonly mood: Mood = {
    speed: 0, alert: 0, happy: 0, chomp: 0, gape: 0, snaps: this.snaps, gazeYaw: 0, gazePitch: 0,
  };

  constructor(rig: ClawdiaRig, habitat: Habitat) {
    this.rig = rig;
    this.habitat = habitat;
    this.poser = new Poser(rig);
    this.position = new THREE.Vector3(-(habitat.view.bounds.x + 3.5), 0.5, -0.6);
  }

  /** True while she is (or is about to be) in the guard pose; she ignores food then. */
  get guarding(): boolean {
    return this.guardingNow;
  }

  /** Rears up and snaps both claws, one-two; snapping again while up makes her bounce higher. */
  snap(): void {
    const [cutter, crusher] = this.snaps;
    cutter.trigger(1);
    crusher.trigger(1, ONE_TWO);
    if (this.alertTarget === 1) {
      this.alertV += 3.0;
      this.alertHold = Math.max(this.alertHold, 1.8);
      return;
    }
    this.guardSide = Math.sin(this.yaw) < 0 ? -1 : 1;
    this.alertTarget = 1;
    this.alertHold = 2.6;
    this.alertV += 1.6;
  }

  /** She just ate a flake: chomp, wiggle, nip with one claw and burp a few bubbles. */
  eat(): void {
    this.mood.chomp = 1;
    this.mood.gape = 1;
    this.mood.happy = 1.1;
    this.snaps[0].trigger(0.45);
    for (let k = 0; k < 4; k++) {
      tmp.copy(this.mouthWorld).add(offset.set(rr(-0.08, 0.08), rr(0, 0.1), rr(-0.05, 0.05)));
      this.habitat.bubbles.spawn(tmp, rr(0.03, 0.06), rr(-0.1, 0.1), 0.25, rr(-0.1, 0.1));
    }
  }

  /** Whether `ray` touches her (a generous sphere around the carapace). */
  hitTest(ray: THREE.Ray): boolean {
    this.rig.middle.getWorldPosition(hitSphere.center);
    hitSphere.radius = 1.05;
    return ray.intersectsSphere(hitSphere);
  }

  /**
   * Advances her by `dt` seconds. `pointer` is where someone is pointing into
   * the tank (at her depth), or null when nobody is; she glances toward it.
   */
  update(dt: number, t: number, pointer: THREE.Vector3 | null): void {
    this.guardingNow = this.mood.alert > 0.35 || this.alertTarget > 0.5;
    const food = this.guardingNow ? null : this.habitat.food.nearest(this.mouthWorld);

    this.swim(dt, food);
    this.turn(dt, food, pointer);
    this.watch(food ?? pointer, food !== null);
    this.springGuard(dt);
    const landed = this.snaps.map((snap) => snap.update(dt));

    this.mood.speed = this.velocity.length();
    this.poser.update(dt, t, this.mood);
    this.mood.chomp = Math.max(0, this.mood.chomp - dt * 3.5);
    this.mood.gape = Math.max(0, this.mood.gape - dt * 4.5);
    this.mood.happy = Math.max(0, this.mood.happy - dt);

    this.rig.root.updateMatrixWorld(true);
    this.mouthWorld.setFromMatrixPosition(this.rig.mouth.matrixWorld);
    this.forward.set(0, 0, 1).applyQuaternion(this.rig.root.quaternion);
    landed.forEach((hit, i) => hit && this.landSnap(i));
    this.breathe(dt);
  }

  /** Picks somewhere to go and moves toward it, staying inside the visible water. */
  private swim(dt: number, food: THREE.Vector3 | null): void {
    const { position: pos, velocity: vel, target } = this;
    const { view } = this.habitat;
    const bounds = view.bounds;
    let maxSpeed = 0.65 * MOTION;
    let response = 1.5;
    if (this.intro) {
      maxSpeed = 1.1;
      if (pos.x > -bounds.x) this.intro = false;
    }
    if (food) {
      target.copy(food).sub(tmp.subVectors(this.mouthWorld, pos)); // bring the mouth, not the middle
      maxSpeed = 1.8;
      response = 3.2;
    } else if (this.guardingNow) {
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
    tmp.subVectors(target, pos);
    const dist = tmp.length();
    tmp.multiplyScalar(dist > 1e-4 ? Math.min(maxSpeed, dist * 1.2) / dist : 0);
    vel.lerp(tmp, 1 - Math.exp(-response * dt));
    pos.addScaledVector(vel, dt);

    const floorY = sandAt(pos.x, pos.z) + (food ? 0.85 : 1.05) + Math.max(0, this.mood.alert) * 0.28;
    const roomX = Math.max(view.halfWidth - 1.35, 0);
    pos.x = clamp(pos.x, this.intro ? -bounds.x - 8 : -roomX, roomX);
    pos.y = clamp(pos.y, floorY, Math.max(floorY, Math.min(food ? view.top - 0.9 : bounds.yMax, view.top - 0.95)));
    pos.z = clamp(pos.z, bounds.zMin, bounds.zMax);
  }

  /** Faces the way she is going, biased toward the viewer, and banks into turns. */
  private turn(dt: number, food: THREE.Vector3 | null, pointer: THREE.Vector3 | null): void {
    const { position: pos, velocity: vel } = this;
    let hx = vel.x * 1.6;
    let hz = vel.z * 1.6 + 0.55;
    let pitchTarget = clamp(-vel.y * 0.55, -0.45, 0.45);
    if (food) {
      const flat = Math.hypot(food.x - pos.x, food.z - pos.z);
      hx = flat > 1e-3 ? (food.x - pos.x) / flat : 0;
      hz = (flat > 1e-3 ? (food.z - pos.z) / flat : 1) + 0.12;
      pitchTarget = clamp(-Math.atan2(food.y - pos.y, Math.max(flat, 0.35)) * 0.9, -0.8, 0.8);
    } else if (this.guardingNow) {
      hx = this.guardSide * 0.5; // three-quarter view, so both claws show
    } else if (pointer) {
      hx += clamp(pointer.x - pos.x, -2, 2) * 0.18;
    }
    const prevYaw = this.yaw;
    this.yaw = dampAngle(this.yaw, Math.atan2(hx, hz), food || this.guardingNow ? 5 : 2.4, dt);
    const yawRate = wrapAngle(this.yaw - prevYaw) / Math.max(dt, 1e-3);
    this.pitch = damp(this.pitch, pitchTarget, 3.2, dt);
    this.roll = damp(this.roll, clamp(-yawRate * 0.2, -0.38, 0.38), 3, dt);
    this.rig.root.position.copy(pos);
    this.rig.root.rotation.set(this.pitch, this.yaw, this.roll);
  }

  /** Points her eyes at `at`, or straight ahead if there is nothing to see. */
  private watch(at: THREE.Vector3 | null, exact: boolean): void {
    const { mood, position: pos } = this;
    if (!at) {
      mood.gazeYaw = mood.gazePitch = 0;
      return;
    }
    // Someone pointing at the glass is on the viewer's side of her, not level with her.
    const dz = exact ? at.z - pos.z : 2;
    mood.gazeYaw = clamp(wrapAngle(Math.atan2(at.x - pos.x, dz) - this.yaw), -0.5, 0.5);
    mood.gazePitch = clamp(-Math.atan2(at.y - pos.y, 2) - this.pitch, -0.4, 0.4);
  }

  /** The guard pose: bouncy on the way up, softer coming down. */
  private springGuard(dt: number): void {
    if (this.alertHold > 0) {
      this.alertHold -= dt;
      if (this.alertHold <= 0) {
        this.alertTarget = 0;
        this.deflate = 1.4;
      }
    }
    const rising = this.alertTarget > 0.5;
    const stiffness = rising ? 78 : 26;
    const damping = rising ? 7.5 : 9;
    this.alertV += (stiffness * (this.alertTarget - this.mood.alert) - damping * this.alertV) * dt;
    this.mood.alert += this.alertV * dt;
  }

  /** A pincer just slammed shut: shake her, and the water around the claw. */
  private landSnap(claw: number): void {
    const { power } = this.snaps[claw];
    tmp.setFromMatrixPosition(this.rig.claws[claw].tip.matrixWorld);
    this.habitat.effects.burst(tmp, this.forward, power);
    this.poser.jolt(power * MOTION);
  }

  /** The odd bubble from her mouth, and a stream of them as she relaxes from the guard pose. */
  private breathe(dt: number): void {
    const { bubbles } = this.habitat;
    const { forward } = this;
    this.bubbleIn -= dt;
    if (this.bubbleIn <= 0 && !this.guardingNow) {
      this.bubbleIn = rr(2.5, 6.5);
      const n = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < n; i++) {
        tmp
          .copy(this.mouthWorld)
          .addScaledVector(forward, 0.05 + i * 0.05)
          .add(offset.set(rr(-0.03, 0.03), i * 0.09, rr(-0.03, 0.03)));
        bubbles.spawn(tmp, rr(0.04, 0.085), forward.x * 0.3, 0.15, forward.z * 0.3);
      }
    }
    if (this.deflate > 0) {
      this.deflate -= dt;
      if (rand() < 36 * smoothstep(0, 0.4, this.deflate) * dt) {
        tmp.copy(this.mouthWorld).add(offset.set(rr(-0.04, 0.04), rr(-0.04, 0.04), rr(-0.04, 0.04)));
        bubbles.spawn(tmp, rr(0.035, 0.1), forward.x * 0.9, 0.2, forward.z * 0.9);
      }
    }
  }

  private pickWander(): void {
    const b = this.habitat.view.bounds;
    this.wanderT = rr(3.5, 7);
    this.target.set(
      rr(-b.x, b.x) * 0.9,
      rr(b.yMin + 0.2, Math.min(b.yMax, 1.3)),
      rr(b.zMin * 0.7, b.zMax * 0.8),
    );
  }
}
