import { describe, expect, it } from 'vitest';
import { ClawSnap, HIT_AT, ONE_TWO, RECOVER, STRIKE, WINDUP, snapPose } from '../src/creature/snap';

const poseAt = (age: number) => snapPose(age, { open: 0, thrust: 0, hold: 0 });

/** Runs a claw for `seconds` and returns the times at which it slammed shut. */
function hits(snap: ClawSnap, seconds: number, dt: number): number[] {
  const at: number[] = [];
  for (let i = 1; i * dt <= seconds; i++) if (snap.update(dt)) at.push(i * dt);
  return at;
}

describe('snapPose', () => {
  it('opens wide and draws back before striking', () => {
    const cocked = poseAt(WINDUP - 1e-6);
    expect(cocked.open).toBeCloseTo(1, 3);
    expect(cocked.thrust).toBeLessThan(-0.4);
  });

  it('is fully shut and punched forward at the moment of impact', () => {
    const impact = poseAt(HIT_AT);
    expect(impact.open).toBeCloseTo(0, 6);
    expect(impact.thrust).toBeCloseTo(1, 6);
  });

  it('closes faster and faster through the strike', () => {
    const early = poseAt(WINDUP).open - poseAt(WINDUP + STRIKE / 2).open;
    const late = poseAt(WINDUP + STRIKE / 2).open - poseAt(HIT_AT - 1e-9).open;
    expect(late).toBeGreaterThan(early);
  });

  it('moves smoothly everywhere except the strike', () => {
    const step = 1e-3;
    for (let age = 0; age < HIT_AT + RECOVER; age += step) {
      if (age > WINDUP - step && age < HIT_AT + step) continue;
      expect(Math.abs(poseAt(age + step).open - poseAt(age).open)).toBeLessThan(0.03);
    }
  });

  it('hands control back once it has settled', () => {
    expect(poseAt(HIT_AT + RECOVER)).toEqual({ open: 0, thrust: 0, hold: 0 });
    expect(poseAt(HIT_AT + RECOVER - 1e-4).hold).toBeLessThan(0.01);
  });
});

describe('ClawSnap', () => {
  it.each([1 / 144, 1 / 60, 1 / 20])('lands exactly once at a frame time of %f s', (dt) => {
    const snap = new ClawSnap();
    snap.trigger(1);
    const landed = hits(snap, 2, dt);
    expect(landed).toHaveLength(1);
    expect(landed[0]).toBeGreaterThanOrEqual(HIT_AT - 1e-9);
    expect(landed[0]).toBeLessThan(HIT_AT + dt + 1e-9);
  });

  it('waits out its delay, so two claws land one after the other', () => {
    const first = new ClawSnap();
    const second = new ClawSnap();
    first.trigger(1);
    second.trigger(1, ONE_TWO);
    expect(hits(second, 2, 1 / 240)[0] - hits(first, 2, 1 / 240)[0]).toBeCloseTo(ONE_TWO, 2);
  });

  it('answers frantic clicking with one follow-up, not a backlog', () => {
    const snap = new ClawSnap();
    for (let i = 0; i < 10; i++) snap.trigger(1);
    expect(hits(snap, 5, 1 / 60)).toHaveLength(2);
  });

  it('never lands when it was not triggered', () => {
    expect(hits(new ClawSnap(), 3, 1 / 60)).toHaveLength(0);
  });
});
