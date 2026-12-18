import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetRandom } from '../src/util/random';
import { View } from '../src/view';
import { Bubbles } from '../src/world/bubbles';
import { FoodFlakes } from '../src/world/food';
import { sandAt } from '../src/world/terrain';

const STEP = 1 / 60;

function setup() {
  const scene = new THREE.Scene();
  const view = new View();
  view.resize(1600, 900);
  const food = new FoodFlakes(scene, new Bubbles(scene), view);
  return { scene, view, food };
}

function run(food: FoodFlakes, seconds: number, mouth: THREE.Vector3 | null = null): number {
  let eaten = 0;
  for (let t = 0; t < seconds; t += STEP) eaten += food.update(STEP, mouth);
  return eaten;
}

describe('FoodFlakes', () => {
  beforeEach(() => resetRandom());

  it('keeps dropped flakes inside the visible water', () => {
    const { view, food } = setup();
    food.drop(new THREE.Vector3(100, 100, 0));
    expect(food.count).toBeGreaterThanOrEqual(1);
    const p = food.nearest(new THREE.Vector3(100, 100, 0));
    expect(p).not.toBeNull();
    expect(p!.x).toBeLessThanOrEqual(view.halfWidth);
    expect(p!.y).toBeLessThanOrEqual(view.top);
  });

  it('never keeps more than ten flakes', () => {
    const { scene, food } = setup();
    const before = scene.children.length;
    for (let i = 0; i < 20; i++) food.drop(new THREE.Vector3(0, 0, 0));
    expect(food.count).toBe(10);
    expect(scene.children.length - before).toBe(10);
  });

  it('sinks to the sand, settles, then fades away', () => {
    const { scene, food } = setup();
    food.drop(new THREE.Vector3(0, 0, 0));
    run(food, 12);
    const p = food.nearest(new THREE.Vector3())!;
    expect(p.y).toBeCloseTo(sandAt(p.x, p.z) + 0.06, 6);
    run(food, 14);
    expect(food.count).toBe(0);
    expect(scene.children.some((c) => c instanceof THREE.Mesh)).toBe(false);
  });

  it('is eaten when a mouth comes close, and not otherwise', () => {
    const { food } = setup();
    food.drop(new THREE.Vector3(0, 0, 0));
    const dropped = food.count;
    expect(run(food, 0.5, new THREE.Vector3(3, 0, 0))).toBe(0);
    expect(food.update(STEP, new THREE.Vector3(0, -0.12, 0))).toBe(dropped);
    expect(food.count).toBe(0);
  });
});
