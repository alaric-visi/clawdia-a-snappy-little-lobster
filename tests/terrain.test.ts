import { describe, expect, it } from 'vitest';
import duneGlsl from '../src/shaders/dune.glsl?raw';
import { SAND_Y, duneH, sandAt } from '../src/world/terrain';

/** Turns the GLSL duneH() into a JS function so the CPU and GPU dunes can be compared. */
function duneFromGlsl(): (x: number, z: number) => number {
  const body = /return([\s\S]*?);/.exec(duneGlsl)?.[1];
  if (!body) throw new Error('could not find duneH() in dune.glsl');
  const js = body
    .replace(/p\.x/g, 'x')
    .replace(/p\.y/g, 'z')
    .replace(/\bsin\(/g, 'Math.sin(')
    .replace(/\bcos\(/g, 'Math.cos(');
  return new Function('x', 'z', `return ${js};`) as (x: number, z: number) => number;
}

describe('terrain', () => {
  it('puts the sand surface at SAND_Y plus the dunes', () => {
    expect(sandAt(1.5, -2)).toBeCloseTo(SAND_Y + duneH(1.5, -2), 12);
  });

  it('keeps the dunes gentle', () => {
    for (let x = -20; x <= 20; x += 0.5) {
      for (let z = -20; z <= 20; z += 0.5) {
        expect(Math.abs(duneH(x, z))).toBeLessThanOrEqual(0.28);
      }
    }
  });

  it('matches the dune shape the sand shader draws', () => {
    const gpu = duneFromGlsl();
    for (const [x, z] of [[0, 0], [1.3, -2.7], [-4.1, -2.1], [7.6, 3.3]]) {
      expect(gpu(x, z)).toBeCloseTo(duneH(x, z), 12);
    }
  });
});
