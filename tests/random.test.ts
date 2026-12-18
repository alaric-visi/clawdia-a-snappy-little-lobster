import { beforeEach, describe, expect, it } from 'vitest';
import { rand, resetRandom, rr } from '../src/util/random';

describe('seeded random', () => {
  beforeEach(() => resetRandom());

  it('repeats the same sequence after a reset', () => {
    const first = Array.from({ length: 5 }, rand);
    resetRandom();
    expect(Array.from({ length: 5 }, rand)).toEqual(first);
  });

  it('starts from the original page’s seed', () => {
    expect(rand()).toBeCloseTo((4021 * 16807) / 2147483647, 12);
  });

  it('stays in range', () => {
    for (let i = 0; i < 10000; i++) {
      const v = rand();
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
      const r = rr(-3, 5);
      expect(r).toBeGreaterThanOrEqual(-3);
      expect(r).toBeLessThanOrEqual(5);
    }
  });
});
