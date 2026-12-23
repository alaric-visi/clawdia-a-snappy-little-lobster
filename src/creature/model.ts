import * as THREE from 'three';
import { Antennae } from './antennae';
import { BodyBuilder } from './body';
import { type AbdomenRig, addAbdomen } from './parts/abdomen';
import { addCarapace } from './parts/carapace';
import { type ClawRig, addClaw } from './parts/claw';
import { type EyeRig, type JawRig, type LegRig, addEyes, addLegs, addMouth } from './parts/limbs';

/** Every part of Clawdia that moves, so the behaviour code can pose her. */
export interface ClawdiaRig {
  /** Positioned and turned in the world. */
  root: THREE.Group;
  /** Idle bobbing. */
  bob: THREE.Group;
  /** The whole body; scales and rears up for the guard pose. */
  core: THREE.Group;
  /** Middle of the carapace, for hit tests. */
  middle: THREE.Object3D;
  abdomen: AbdomenRig;
  claws: ClawRig[];
  legs: LegRig[];
  eyes: EyeRig[];
  mouth: THREE.Bone;
  jaws: JawRig[];
  antennae: Antennae;
}

/** Assembles Clawdia, facing +z: one skinned mesh for her whole body, plus her antennae. */
export function buildClawdia(shell: THREE.Material): ClawdiaRig {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const bob = new THREE.Group();
  root.add(bob);
  const core = new THREE.Group();
  bob.add(core);

  const b = new BodyBuilder(core);
  const body = b.joint(core);
  addCarapace(b, body);
  const abdomen = addAbdomen(b, body);
  const claws = [addClaw(b, body, -1), addClaw(b, body, 1)]; // the second is the crusher
  const legs = addLegs(b, body);
  const eyes = addEyes(b, body);
  const { mouth, jaws } = addMouth(b, body);
  b.build(shell);

  const middle = new THREE.Object3D();
  middle.position.z = 0.3;
  core.add(middle);

  return { root, bob, core, middle, abdomen, claws, legs, eyes, mouth, jaws, antennae: new Antennae(core) };
}
