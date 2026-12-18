import * as THREE from 'three';
import { TAU, smoothstep } from '../util/math';
import { rand, rr } from '../util/random';

const makeCanvas = (width: number, height: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
};

const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas is not available');
  return g;
};

/** Direction for a point on THREE.SphereGeometry's equirectangular UVs (u = 0.25 is the +z "front"). */
const uvToDir = (u: number, v: number): THREE.Vector3 => {
  const th = v * Math.PI;
  const ph = u * TAU;
  return new THREE.Vector3(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th));
};

export interface ShellTextures {
  /** Colour map. */
  map: THREE.CanvasTexture;
  /** White speckles that glow at night (used as an emissive map). */
  glow: THREE.CanvasTexture;
}

/** Mottled lobster shell: deep crimson back fading to a pale belly, plus glowing speckles. */
export function paintShell(anisotropy: number): ShellTextures {
  const W = 1024;
  const H = 512;
  const cMap = makeCanvas(W, H);
  const cGlow = makeCanvas(W, H);
  const g = context2d(cMap);
  const gg = context2d(cGlow);

  const grad = g.createLinearGradient(0, 0, 0, H);
  const stops: [number, string][] = [
    [0, '#5d160c'], [0.16, '#84260f'], [0.32, '#b03c1b'], [0.46, '#d0612c'],
    [0.58, '#e79a55'], [0.72, '#f3c58c'], [1, '#fce4bd'],
  ];
  for (const [offset, colour] of stops) grad.addColorStop(offset, colour);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  gg.fillStyle = '#000';
  gg.fillRect(0, 0, W, H);

  // dark mottling over the back
  for (let i = 0; i < 1100; i++) {
    const u = rand();
    const v = Math.pow(rand(), 1.3) * 0.7;
    const s = Math.max(Math.sin(v * Math.PI), 0.12);
    const r = rr(2, 10);
    g.fillStyle = `rgba(74,18,10,${rr(0.03, 0.11).toFixed(3)})`;
    g.beginPath();
    g.ellipse(u * W, v * H, r / s, r, 0, 0, TAU);
    g.fill();
  }

  // pale freckles
  for (let i = 0; i < 900; i++) {
    const u = rand();
    const v = Math.pow(rand(), 1.2) * 0.58;
    const s = Math.max(Math.sin(v * Math.PI), 0.12);
    const r = rr(0.8, 3);
    g.fillStyle = `rgba(255,216,164,${rr(0.04, 0.16).toFixed(3)})`;
    g.beginPath();
    g.ellipse(u * W, v * H, r / s, r, 0, 0, TAU);
    g.fill();
  }

  // bioluminescent speckles for night mode, spaced so they never touch on the sphere
  const spots: { u: number; v: number; a: number; d: THREE.Vector3 }[] = [];
  for (let tries = 0; spots.length < 70 && tries < 5000; tries++) {
    const u = rand();
    const v = rr(0.06, 0.55);
    const a = rr(0.03, 0.062);
    const d = uvToDir(u, v);
    if (spots.some((s) => d.angleTo(s.d) < a + s.a + 0.06)) continue;
    spots.push({ u, v, a, d });
  }
  for (const s of spots) {
    const ry = (s.a * H) / Math.PI;
    const rx = ry / Math.max(Math.sin(s.v * Math.PI), 0.12); // undo the equirectangular squash
    for (const off of [-W, 0, W]) {
      const x = s.u * W + off;
      const y = s.v * H;
      if (x + rx < 0 || x - rx > W) continue;
      g.fillStyle = 'rgba(255,236,196,0.7)';
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, TAU);
      g.fill();
      gg.fillStyle = '#ffffff';
      gg.beginPath();
      gg.ellipse(x, y, rx * 0.8, ry * 0.8, 0, 0, TAU);
      gg.fill();
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  const glow = new THREE.CanvasTexture(cGlow);
  map.anisotropy = glow.anisotropy = anisotropy;
  return { map, glow };
}

/** Soft vertical beam used for the sun rays. */
export function paintRay(): THREE.CanvasTexture {
  const W = 64;
  const H = 256;
  const c = makeCanvas(W, H);
  const g = context2d(c);
  const img = g.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = ((x + 0.5) / W) * 2 - 1;
      const v = (y + 0.5) / H;
      const profile = Math.exp(-u * u * 4.5) * (1 - smoothstep(0.85, 1, Math.abs(u)));
      const falloff = Math.pow(1 - v, 1.6) * smoothstep(0, 0.08, v);
      const i = (y * W + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.round(255 * profile * falloff);
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}
