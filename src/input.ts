import * as THREE from 'three';
import { damp } from './util/math';

export interface PointerHandlers {
  /** Whether a ray from the camera through the pointer touches Clawdia. */
  hitsClawdia(ray: THREE.Ray): boolean;
  /** Any tap at all (used to dismiss the hint). */
  onTap(): void;
  onTapClawdia(): void;
  /** A tap on open water; `point` is where it meets the z = 0 plane. */
  onTapWater(point: THREE.Vector3): void;
}

/** Taps that move further than this (px) or last longer than this (ms) are drags, not taps. */
const TAP_SLOP = 12;
const TAP_MAX_MS = 700;
/** Seconds the pointer counts as "active" after it last moved. */
const ACTIVE_FOR = 2.5;

/** Tracks the pointer over the canvas for parallax, and turns taps into snaps or food drops. */
export class PointerInput {
  /** Pointer position in normalised device coordinates. */
  readonly ndc = new THREE.Vector2();
  inside = false;
  /** Seconds left of "someone is pointing at the tank". */
  active = 0;
  /** Smoothed pointer position, used for camera parallax. */
  sx = 0;
  sy = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly camera: THREE.Camera;
  private readonly handlers: PointerHandlers;
  private readonly raycaster = new THREE.Raycaster();
  /** A vertical plane facing the camera; its depth is set per query. */
  private readonly depthPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly hit = new THREE.Vector3();
  private down: { x: number; y: number; t: number } | null = null;

  constructor(canvas: HTMLCanvasElement, camera: THREE.Camera, handlers: PointerHandlers) {
    this.canvas = canvas;
    this.camera = camera;
    this.handlers = handlers;

    canvas.addEventListener('pointermove', (e) => {
      this.setFromEvent(e);
      this.inside = true;
      this.active = ACTIVE_FOR;
      if (e.pointerType === 'mouse') canvas.style.cursor = this.overClawdia() ? 'pointer' : 'default';
    });
    canvas.addEventListener('pointerleave', () => {
      this.inside = false;
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.setFromEvent(e);
      this.inside = true;
      this.active = ACTIVE_FOR;
      this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!this.down) return;
      const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
      const held = performance.now() - this.down.t;
      this.down = null;
      if (moved > TAP_SLOP || held > TAP_MAX_MS) return;
      this.setFromEvent(e);
      handlers.onTap();
      if (this.overClawdia()) {
        handlers.onTapClawdia();
        return;
      }
      if (this.pointAtDepth(0, this.hit)) handlers.onTapWater(this.hit);
    });
    canvas.addEventListener('pointercancel', () => {
      this.down = null;
    });
  }

  /** True while someone is pointing at the tank. */
  get interacting(): boolean {
    return this.active > 0 && this.inside;
  }

  update(dt: number): void {
    this.active = Math.max(0, this.active - dt);
    this.sx = damp(this.sx, this.inside ? this.ndc.x : 0, 1.8, dt);
    this.sy = damp(this.sy, this.inside ? this.ndc.y : 0, 1.8, dt);
  }

  /**
   * Where the pointer meets the plane z = `depth` (facing the camera), written
   * into `out`. Returns null if the plane is behind the camera.
   */
  pointAtDepth(depth: number, out: THREE.Vector3): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.depthPlane.constant = -depth;
    return this.raycaster.ray.intersectPlane(this.depthPlane, out);
  }

  private setFromEvent(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  private overClawdia(): boolean {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.handlers.hitsClawdia(this.raycaster.ray);
  }
}
