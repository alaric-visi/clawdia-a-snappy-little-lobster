import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PointerInput } from '../src/input';
import { View } from '../src/view';

// PointerInput only needs addEventListener from the canvas for these checks.
const fakeCanvas = { addEventListener() {} } as unknown as HTMLCanvasElement;
const handlers = { hitsClawdia: () => false, onTap() {}, onTapClawdia() {}, onTapWater() {} };

describe('PointerInput.pointAtDepth', () => {
  const view = new View();
  view.resize(1600, 900);
  view.aim(0.3, -0.2); // with some parallax, as in the running app
  const input = new PointerInput(fakeCanvas, view.camera, handlers);

  it('lands on the plane at the requested depth', () => {
    input.ndc.set(0.5, -0.2);
    const p = input.pointAtDepth(-0.6, new THREE.Vector3());
    expect(p).not.toBeNull();
    expect(p!.z).toBeCloseTo(-0.6, 9);
  });

  it('is right under the pointer on screen', () => {
    for (const [x, y, depth] of [[-0.7, 0.3, 1.1], [0.9, -0.8, -2.4], [0, 0, 0]]) {
      input.ndc.set(x, y);
      const back = input.pointAtDepth(depth, new THREE.Vector3())!.project(view.camera);
      expect(back.x).toBeCloseTo(x, 6);
      expect(back.y).toBeCloseTo(y, 6);
    }
  });

  it('follows the pointer from one side of the tank to the other', () => {
    input.ndc.set(-0.9, 0);
    const left = input.pointAtDepth(-0.6, new THREE.Vector3())!.x;
    input.ndc.set(0.9, 0);
    const right = input.pointAtDepth(-0.6, new THREE.Vector3())!.x;
    expect(left).toBeLessThan(-2);
    expect(right).toBeGreaterThan(2);
  });
});
