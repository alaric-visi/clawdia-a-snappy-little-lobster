import { lerp } from './math';

/** Repeatable pseudo-random value in [0, 1) for an integer lattice point. */
const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const fade = (t: number): number => t * t * (3 - 2 * t);
const wrap = (v: number, period: number): number => ((v % period) + period) % period;

/** Smooth 2D value noise in [0, 1] that repeats every `period` units. */
export function tileNoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = fade(x - ix);
  const v = fade(y - iy);
  const x0 = wrap(ix, period);
  const x1 = wrap(ix + 1, period);
  const y0 = wrap(iy, period);
  const y1 = wrap(iy + 1, period);
  return lerp(
    lerp(hash(x0, y0, seed), hash(x1, y0, seed), u),
    lerp(hash(x0, y1, seed), hash(x1, y1, seed), u),
    v,
  );
}

/** Several octaves of `tileNoise` over a unit tile, in [0, 1]. */
export function tileFbm(u: number, v: number, period: number, octaves: number, seed: number): number {
  let sum = 0;
  let total = 0;
  for (let o = 0, amp = 1, p = period; o < octaves; o++, amp *= 0.5, p *= 2) {
    sum += amp * tileNoise(u * p, v * p, p, seed + o);
    total += amp;
  }
  return sum / total;
}

/** Distance to the nearest scattered point, over a unit tile of `cells` × `cells` cells. In cell units. */
export function tileCells(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let best = 8;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = wrap(ix + i, cells);
      const cy = wrap(iy + j, cells);
      const dx = ix + i + hash(cx, cy, seed) - x;
      const dy = iy + j + hash(cx, cy, seed + 1) - y;
      best = Math.min(best, dx * dx + dy * dy);
    }
  }
  return Math.sqrt(best);
}

/** Smooth 3D value noise in [0, 1]. */
export function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const u = fade(x - ix);
  const v = fade(y - iy);
  const w = fade(z - iz);
  const layer = (k: number): number =>
    lerp(
      lerp(hash(ix, iy, k + seed), hash(ix + 1, iy, k + seed), u),
      lerp(hash(ix, iy + 1, k + seed), hash(ix + 1, iy + 1, k + seed), u),
      v,
    );
  return lerp(layer(iz), layer(iz + 1), w);
}
