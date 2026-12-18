/** World height of the flat sand before dunes are added. */
export const SAND_Y = -2.3;

/** Dune height at (x, z). Must match src/shaders/dune.glsl, which shapes the sand on the GPU. */
export const duneH = (x: number, z: number): number =>
  0.16 * Math.sin(x * 0.35 + 1.3) * Math.cos(z * 0.3) +
  0.07 * Math.sin(x * 0.9 + z * 0.6) +
  0.05 * Math.cos(z * 1.1 - x * 0.4);

/** World height of the sand surface at (x, z). */
export const sandAt = (x: number, z: number): number => SAND_Y + duneH(x, z);
