import { clamp, lerp, smoothstep } from '../util/math';

/** Seconds a claw spends opening wide and drawing back before it strikes. */
export const WINDUP = 0.17;
/** Seconds the pincer takes to slam shut. */
export const STRIKE = 0.045;
/** Seconds from the start of a snap to the moment it lands. */
export const HIT_AT = WINDUP + STRIKE;
/** Seconds to shake off the recoil and settle. */
export const RECOVER = 0.5;
/** How long the second claw waits after the first, for a quick one-two. */
export const ONE_TWO = 0.17;

export interface SnapPose {
  /** Pincer openness the snap wants: 0 shut, 1 wide. */
  open: number;
  /** Arm movement: negative draws back, positive punches forward. */
  thrust: number;
  /** How much the snap overrides the claw's resting pose (0–1). */
  hold: number;
}

/** Pose of a claw `age` seconds into a snap. Pure, so the timing can be tested on its own. */
export function snapPose(age: number, out: SnapPose): SnapPose {
  if (age < 0 || age >= HIT_AT + RECOVER) {
    out.open = out.thrust = out.hold = 0;
  } else if (age < WINDUP) {
    // wind up: gape wide and cock the arm, straining harder toward the end
    const s = age / WINDUP;
    out.open = smoothstep(0, 0.85, s);
    out.thrust = -0.45 * smoothstep(0, 1, s);
    out.hold = smoothstep(0, 0.35, s);
  } else if (age < HIT_AT) {
    // strike: speed builds all the way to the hit
    const s = (age - WINDUP) / STRIKE;
    out.open = 1 - s * s;
    out.thrust = lerp(-0.45, 1, s * s);
    out.hold = 1;
  } else {
    // recoil: the pincer chatters once, the arm rings and settles
    const s = age - HIT_AT;
    out.open = 0.2 * Math.abs(Math.sin(s * 26)) * Math.exp(-s * 13);
    out.thrust = Math.exp(-s * 8) * Math.cos(s * 17);
    out.hold = 1 - smoothstep(RECOVER * 0.4, RECOVER, s);
  }
  return out;
}

/** One claw's snapping: at most one strike under way and one more waiting. */
export class ClawSnap {
  readonly pose: SnapPose = { open: 0, thrust: 0, hold: 0 };
  /** Strength of the current strike (1 = full). */
  power = 0;

  private age = Infinity;
  private queued = 0;

  /** Starts a snap after `delay` seconds, or lines one up if this claw is already winding up. */
  trigger(power: number, delay = 0): void {
    if (this.age < HIT_AT) {
      this.queued = Math.max(this.queued, power);
      return;
    }
    this.start(power, delay);
  }

  /** Advances the snap. Returns true on the one update in which the claw slams shut. */
  update(dt: number): boolean {
    const before = this.age;
    this.age += dt;
    const hit = before < HIT_AT && this.age >= HIT_AT;
    snapPose(this.age, this.pose);
    this.pose.open *= clamp(this.power, 0, 1);
    this.pose.thrust *= this.power;
    // Let a waiting strike follow once the last one has visibly landed.
    if (this.queued > 0 && this.age > HIT_AT + 0.1) {
      this.start(this.queued, 0);
      this.queued = 0;
    }
    return hit;
  }

  private start(power: number, delay: number): void {
    this.power = power;
    this.age = -delay;
  }
}
