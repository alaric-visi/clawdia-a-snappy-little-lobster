import { describe, expect, it } from 'vitest';
import { TAU, clamp, damp, dampAngle, lerp, smoothstep, wrapAngle } from '../src/util/math';

describe('math helpers', () => {
  it('clamps', () => {
    expect(clamp(-1, 0, 1)).toBe(0);
    expect(clamp(2, 0, 1)).toBe(1);
    expect(clamp(0.25, 0, 1)).toBe(0.25);
  });

  it('lerps', () => {
    expect(lerp(2, 4, 0)).toBe(2);
    expect(lerp(2, 4, 0.5)).toBe(3);
    expect(lerp(2, 4, 1)).toBe(4);
  });

  it('smoothsteps between the edges, including reversed edges', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(1, 0, 0)).toBe(1);
  });

  it('damps independently of frame rate', () => {
    let a = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 1, 3, 1 / 60);
    let b = 0;
    for (let i = 0; i < 30; i++) b = damp(b, 1, 3, 1 / 30);
    expect(a).toBeCloseTo(b, 10);
    expect(a).toBeCloseTo(1 - Math.exp(-3), 10);
  });

  it('wraps angles into (-π, π]', () => {
    expect(wrapAngle(TAU + 0.5)).toBeCloseTo(0.5);
    expect(wrapAngle(-TAU - 0.5)).toBeCloseTo(-0.5);
  });

  it('turns the short way round', () => {
    // From just below +π to just above -π is a small step across the seam.
    const next = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 100, 1);
    expect(wrapAngle(next)).toBeCloseTo(-Math.PI + 0.1, 5);
    const halfway = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, Math.LN2, 1);
    expect(Math.abs(wrapAngle(halfway))).toBeCloseTo(Math.PI, 5);
  });
});
