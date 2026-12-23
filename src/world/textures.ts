import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../util/math';
import { tileCells, tileFbm } from '../util/noise';
import { createRandom } from '../util/random';

const byte = (v: number): number => Math.round(clamp(v, 0, 1) * 255);

/** A repeating, mipmapped texture made from raw bytes. */
function tilingTexture(data: Uint8Array<ArrayBuffer>, size: number, format: THREE.PixelFormat): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, size, size, format);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** What a detail texture holds at one point of its unit tile. */
interface DetailSample {
  /** Bump height; only its slope is stored. */
  height: number;
  mottle: number;
  pattern: number;
}

/** Packs bumps and pigment into one RGBA texture; see shaders/detail.glsl for the channels. */
function paintDetail(size: number, slopeScale: number, sample: (u: number, v: number) => DetailSample): THREE.DataTexture {
  const heights = new Float32Array(size * size);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const s = sample(x / size, y / size);
      heights[i] = s.height;
      data[i * 4 + 2] = byte(s.mottle);
      data[i * 4 + 3] = byte(s.pattern);
    }
  }
  const at = (x: number, y: number): number => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      data[i] = byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * slopeScale);
      data[i + 1] = byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * slopeScale);
    }
  }
  return tilingTexture(data, size, THREE.RGBAFormat);
}

/** Round freckles scattered over a unit tile without touching each other. */
function scatterFreckles(count: number): { x: number; y: number; r: number }[] {
  const { rand, rr } = createRandom(77);
  const freckles: { x: number; y: number; r: number }[] = [];
  const gap = (a: number, b: number): number => Math.abs(a - b - Math.round(a - b));
  for (let tries = 0; freckles.length < count && tries < 4000; tries++) {
    const f = { x: rand(), y: rand(), r: rr(0.011, 0.034) };
    if (freckles.every((o) => Math.hypot(gap(f.x, o.x), gap(f.y, o.y)) > f.r + o.r + 0.03)) freckles.push(f);
  }
  return freckles;
}

/** Lobster shell: pores and pimples, blotchy pigment, and freckles that glow at night. */
export function paintShellDetail(): THREE.DataTexture {
  const freckles = scatterFreckles(46);
  return paintDetail(512, 9, (u, v) => {
    let freckle = 0;
    for (const f of freckles) {
      const dx = u - f.x - Math.round(u - f.x);
      const dy = v - f.y - Math.round(v - f.y);
      const d2 = dx * dx + dy * dy;
      if (d2 < f.r * f.r * 1.5) freckle = Math.max(freckle, 1 - smoothstep(0.72, 1.12, Math.sqrt(d2) / f.r));
    }
    const pore = smoothstep(0.34, 0.05, tileCells(u, v, 26, 11));
    const pimple = smoothstep(0.4, 0.0, tileCells(u, v, 11, 31));
    const blotch = tileFbm(u, v, 5, 4, 3);
    return {
      height: pimple * 0.1 - pore * 0.05 + blotch * 0.12 + freckle * 0.05,
      mottle: smoothstep(0.25, 0.75, blotch) * (1 - pore * 0.35),
      pattern: freckle,
    };
  });
}

/** Weathered rock and coral: cracks, pits and speckled colour. */
export function paintRockDetail(): THREE.DataTexture {
  return paintDetail(256, 5, (u, v) => {
    const rough = tileFbm(u, v, 4, 5, 51);
    const crack = smoothstep(0.022, 0, Math.abs(tileFbm(u, v, 3, 5, 87) - 0.5));
    // Pits only where the rock is already worn, so they never form a regular pattern.
    const worn = smoothstep(0.5, 0.66, tileFbm(u, v, 4, 2, 19));
    const pit = smoothstep(0.3, 0.05, tileCells(u, v, 30, 71)) * worn;
    return { height: rough * 0.6 - crack * 0.06 - pit * 0.05, mottle: smoothstep(0.25, 0.75, rough), pattern: Math.max(crack, pit) };
  });
}

/**
 * Real caustics, baked once. A grid of light rays is bent by a rippled water
 * surface and counted where it lands, so rays pile up into the bright web.
 */
export function paintCaustics(size = 512): THREE.DataTexture {
  const { rand, rr } = createRandom(909);
  // Whole numbers of waves across the tile, so it repeats without a seam.
  const waves = Array.from({ length: 22 }, () => {
    const angle = rand() * TAU;
    const n = rr(1.5, 6.5);
    const kx = Math.round(Math.cos(angle) * n);
    const ky = Math.round(Math.sin(angle) * n);
    return { kx, ky, phase: rand() * TAU, bend: 0.0135 / Math.pow(Math.max(1, Math.hypot(kx, ky)), 0.9) };
  });
  // Each wave's slope along one axis only needs its own phase, so tabulate sine over the grid.
  const rays = size * 2;
  const hits = new Float32Array(size * size);
  const sine = new Float32Array(rays);
  for (let i = 0; i < rays; i++) sine[i] = Math.sin((i / rays) * TAU);
  const offsets = waves.map((w) => Math.floor((w.phase / TAU) * rays));
  const mask = rays - 1;
  for (let j = 0; j < rays; j++) {
    for (let i = 0; i < rays; i++) {
      let dx = 0;
      let dy = 0;
      for (let k = 0; k < waves.length; k++) {
        const w = waves[k];
        const s = sine[(w.kx * i + w.ky * j + offsets[k]) & mask] * w.bend;
        dx += s * w.kx;
        dy += s * w.ky;
      }
      const x = Math.floor((i / rays + dx * 0.32) * size) & (size - 1);
      const y = Math.floor((j / rays + dy * 0.32) * size) & (size - 1);
      hits[y * size + x] += 0.25;
    }
  }
  const data = new Uint8Array(size * size);
  const at = (x: number, y: number): number => hits[(y & (size - 1)) * size + (x & (size - 1))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const soft =
        (at(x, y) * 4 + (at(x + 1, y) + at(x - 1, y) + at(x, y + 1) + at(x, y - 1)) * 2 +
          at(x + 1, y + 1) + at(x - 1, y - 1) + at(x + 1, y - 1) + at(x - 1, y + 1)) / 16;
      data[y * size + x] = byte(Math.max(0, soft - 0.55) * 0.3);
    }
  }
  return tilingTexture(data, size, THREE.RedFormat);
}

/** Soft vertical beam used for the sun rays. */
export function paintRay(): THREE.DataTexture {
  const W = 64;
  const H = 256;
  const data = new Uint8Array(W * H * 4).fill(255);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = ((x + 0.5) / W) * 2 - 1;
      const depth = 1 - (y + 0.5) / H; // rows run bottom to top
      const profile = Math.exp(-u * u * 4.5) * (1 - smoothstep(0.85, 1, Math.abs(u)));
      data[(y * W + x) * 4 + 3] = byte(profile * Math.pow(1 - depth, 1.6) * smoothstep(0, 0.08, depth));
    }
  }
  const texture = new THREE.DataTexture(data, W, H);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
