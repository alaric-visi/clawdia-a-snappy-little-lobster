import { describe, expect, it } from 'vitest';
import { noise3, tileCells, tileFbm, tileNoise } from '../src/util/noise';
import { curve } from '../src/util/sculpt';

describe('noise', () => {
  it('tiles without a seam', () => {
    for (let i = 0; i < 40; i++) {
      const v = i / 40;
      expect(tileNoise(0, v * 6, 6, 1)).toBeCloseTo(tileNoise(6, v * 6, 6, 1), 9);
      expect(tileFbm(0, v, 4, 4, 2)).toBeCloseTo(tileFbm(1, v, 4, 4, 2), 9);
      expect(tileCells(v, 0, 9, 3)).toBeCloseTo(tileCells(v, 1, 9, 3), 9);
    }
  });

  it('stays between 0 and 1, including at negative coordinates', () => {
    for (let i = 0; i < 2000; i++) {
      const n = noise3(i * 0.37 - 300, i * 0.21 - 50, -i * 0.13, 5);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(1);
    }
  });
});

describe('curve', () => {
  const c = curve([[0, 0], [0.3, 2], [0.6, 2], [1, 0.5]]);

  it('passes through its points', () => {
    expect(c(0)).toBeCloseTo(0);
    expect(c(0.3)).toBeCloseTo(2);
    expect(c(1)).toBeCloseTo(0.5);
  });

  it('never overshoots them', () => {
    for (let s = 0; s <= 1; s += 0.01) {
      expect(c(s)).toBeGreaterThanOrEqual(-1e-9);
      expect(c(s)).toBeLessThanOrEqual(2 + 1e-9);
    }
  });
});
