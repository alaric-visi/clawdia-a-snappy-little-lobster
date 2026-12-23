import * as THREE from 'three';
import { MOTION } from './util/env';
import { SAND_Y } from './world/terrain';

/** How far a jolt pushes the camera, and how fast it dies away per second. */
const JOLT = 0.05;
const JOLT_FADE = 9;

/** The box Clawdia wanders in, refitted whenever the screen changes shape. */
export interface SwimBounds {
  x: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

/** The camera, plus how much of the world it shows, so Clawdia stays framed on any screen. */
export class View {
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  /** Point the camera looks at. */
  readonly look = new THREE.Vector3(0, -0.15, 0);
  /** tan(fov / 2) */
  readonly tanHalf: number;
  /** Camera distance from the look point. */
  distance = 7.3;
  /** Half the visible width at the look point's depth. */
  halfWidth = 4;
  /** Highest visible y at the look point's depth. */
  top = 2.5;
  readonly bounds: SwimBounds = { x: 2.6, yMin: SAND_Y + 1.35, yMax: 2.0, zMin: -2.4, zMax: 1.1 };

  /** Strength left in the last jolt. */
  private shake = 0;
  private shakeT = 0;

  constructor() {
    this.tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
  }

  /** Backs the camera off far enough to fit the scene into a `width` × `height` view. */
  resize(width: number, height: number): void {
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.distance = Math.max(2.5, 2.1 / aspect) / this.tanHalf;
    this.camera.updateProjectionMatrix();
    const halfHeight = this.distance * this.tanHalf;
    this.halfWidth = halfHeight * aspect;
    this.top = this.look.y + halfHeight;
    this.bounds.x = Math.max(0.3, this.halfWidth - 1.7);
    this.bounds.yMax = Math.max(0.6, Math.min(2.2, this.top - 1.5));
  }

  /** Knocks the camera, as when a claw snaps. Skipped for people who ask for less motion. */
  jolt(strength: number): void {
    if (MOTION < 1) return;
    this.shake = strength;
    this.shakeT = 0;
  }

  update(dt: number): void {
    this.shakeT += dt;
    this.shake *= Math.exp(-JOLT_FADE * dt);
  }

  /** Places the camera with a gentle parallax offset (`sx`, `sy` in -1…1). */
  aim(sx: number, sy: number): void {
    const knock = this.shake * JOLT;
    this.camera.position.set(
      sx * 0.5 * MOTION + knock * 0.6 * Math.sin(this.shakeT * 61),
      0.55 + sy * 0.28 * MOTION + knock * Math.cos(this.shakeT * 53),
      this.distance - knock * 3,
    );
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();
  }
}
