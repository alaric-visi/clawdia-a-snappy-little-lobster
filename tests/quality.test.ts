import { describe, expect, it } from 'vitest';
import { PIXEL_BUDGETS, QualityGovernor, pixelRatioFor } from '../src/quality';

/** Feeds `frames` frames, each as slow as `ms` says for the current level. */
function run(governor: QualityGovernor, frames: number, ms: (level: number) => number): void {
  for (let i = 0; i < frames; i++) governor.record(ms(governor.level));
}

describe('pixelRatioFor', () => {
  it('uses the full sharpness of a laptop screen', () => {
    expect(pixelRatioFor(1440, 900, 2, PIXEL_BUDGETS[0])).toBe(2);
  });

  it('keeps a 5K screen within the budget', () => {
    const ratio = pixelRatioFor(2560, 1440, 2, PIXEL_BUDGETS[0]);
    expect(2560 * 1440 * ratio ** 2).toBeCloseTo(PIXEL_BUDGETS[0], 0);
  });

  it('never exceeds the screen’s own ratio', () => {
    expect(pixelRatioFor(800, 600, 1, PIXEL_BUDGETS[0])).toBe(1);
  });
});

describe('QualityGovernor', () => {
  it('leaves a fast computer at full quality', () => {
    const governor = new QualityGovernor();
    run(governor, 2000, () => 16.7);
    expect(governor.level).toBe(0);
  });

  it('steps down until frames are smooth, then stays there', () => {
    const governor = new QualityGovernor();
    run(governor, 5000, (level) => [40, 28, 18, 12][level]);
    expect(governor.level).toBe(2);
  });

  it('goes back up when a lower resolution does not help, as on a 30 Hz display', () => {
    const governor = new QualityGovernor();
    run(governor, 5000, () => 33.3);
    expect(governor.level).toBe(0);
  });

  it('forgives a stuttering start while shaders compile', () => {
    const governor = new QualityGovernor();
    run(governor, 40, () => 120);
    run(governor, 2000, () => 16.7);
    expect(governor.level).toBe(0);
  });

  it('ignores pauses such as a hidden tab', () => {
    const governor = new QualityGovernor();
    run(governor, 2000, () => 4000);
    expect(governor.level).toBe(0);
  });

  it('never goes below the lowest level', () => {
    const governor = new QualityGovernor();
    run(governor, 20000, (level) => 200 - level * 40);
    expect(governor.level).toBe(PIXEL_BUDGETS.length - 1);
  });
});
