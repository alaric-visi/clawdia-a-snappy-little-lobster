import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { type ClawdiaRig, buildClawdia } from '../src/creature/model';
import { gapeAngle } from '../src/creature/parts/claw';
import { type Mood, Poser } from '../src/creature/pose';
import { ClawSnap } from '../src/creature/snap';

/** Plan budget: 250,000 for the whole scene, with Clawdia drawn twice (once for her shadow). */
const MAX_TRIANGLES = 70_000;

const calm = (): Mood => ({
  speed: 0, alert: 0, happy: 0, chomp: 0, gape: 0, snaps: [new ClawSnap(), new ClawSnap()], gazeYaw: 0, gazePitch: 0,
});

describe('Clawdia’s model', () => {
  let rig: ClawdiaRig;
  let body: THREE.SkinnedMesh;
  beforeAll(() => {
    rig = buildClawdia(new THREE.MeshBasicMaterial());
    body = rig.core.children.find((c) => c instanceof THREE.SkinnedMesh) as THREE.SkinnedMesh;
  });

  it('is a single body mesh within the triangle budget', () => {
    let meshes = 0;
    let triangles = 0;
    rig.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      meshes++;
      triangles += o.geometry.index.count / 3;
    });
    expect(meshes).toBe(2); // body and antennae
    expect(triangles).toBeLessThan(MAX_TRIANGLES);
  });

  it('has no broken vertices', () => {
    for (const name of ['position', 'normal', 'color', 'aSurface']) {
      const { array } = body.geometry.getAttribute(name);
      expect(array.every(Number.isFinite), name).toBe(true);
    }
  });

  it('is symmetrical apart from her claws', () => {
    const [left, right] = rig.eyes;
    expect(left.stalk.position.x).toBeCloseTo(-right.stalk.position.x);
    expect(rig.legs).toHaveLength(8);
  });

  it('keeps every joint finite through a hard snap at the slowest frame rate', () => {
    const poser = new Poser(rig);
    const mood = { ...calm(), alert: 1.2, speed: 1 };
    mood.snaps.forEach((snap) => snap.trigger(1));
    for (let i = 0; i < 60; i++) {
      if (mood.snaps.map((snap) => snap.update(1 / 20)).includes(true)) poser.jolt(1);
      poser.update(1 / 20, i / 20, mood);
    }
    rig.root.updateMatrixWorld(true);
    for (const bone of body.skeleton.bones) expect(bone.matrixWorld.elements.every(Number.isFinite)).toBe(true);
    expect(rig.core.rotation.x).toBeGreaterThan(-1);
    expect(rig.core.rotation.x).toBeLessThan(1);
  });

  it('opens the pincer wider as it is told to', () => {
    expect(gapeAngle(0)).toBeCloseTo(0);
    expect(gapeAngle(1)).toBeLessThan(gapeAngle(0.5));
  });
});
