import * as THREE from 'three';
import bubbleFrag from '../shaders/bubble.frag.glsl?raw';
import bubbleVert from '../shaders/bubble.vert.glsl?raw';
import { TAU, lerp, smoothstep } from '../util/math';
import { rand, rr } from '../util/random';

const MAX_BUBBLES = 320;
/** Bubbles fade out as they near this height. */
const SURFACE_Y = 7.5;
/** Bubbles smaller than this stop quickly in the water and soon dissolve. */
const TINY = 0.03;

interface Bubble {
  on: boolean;
  p: THREE.Vector3;
  v: THREE.Vector3;
  size: number;
  age: number;
  life: number;
  ph: number;
}

/** A pool of rising bubbles, drawn as one point cloud with a procedural shader. */
export class Bubbles {
  readonly uniforms = {
    uScale: { value: 300 },
    uColor: { value: new THREE.Color('#ffffff') },
  };

  private readonly geometry = new THREE.BufferGeometry();
  private readonly positions = new Float32Array(MAX_BUBBLES * 3);
  private readonly sizes = new Float32Array(MAX_BUBBLES);
  private readonly alphas = new Float32Array(MAX_BUBBLES);
  private readonly pool: Bubble[] = Array.from({ length: MAX_BUBBLES }, () => ({
    on: false,
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    size: 0,
    age: 0,
    life: 0,
    ph: 0,
  }));
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: bubbleVert,
      fragmentShader: bubbleFrag,
      transparent: true,
      depthWrite: false,
    });
    const points = new THREE.Points(this.geometry, material);
    points.frustumCulled = false;
    scene.add(points);
  }

  /** Releases a bubble at `p` (copied) with an initial velocity. Does nothing if the pool is full. */
  spawn(p: THREE.Vector3, size: number, vx: number, vy: number, vz: number): void {
    for (let k = 0; k < MAX_BUBBLES; k++) {
      const i = (this.cursor + k) % MAX_BUBBLES;
      const b = this.pool[i];
      if (b.on) continue;
      b.on = true;
      b.p.copy(p);
      b.v.set(vx, vy, vz);
      b.size = size;
      b.age = 0;
      b.life = size < TINY ? rr(1.1, 2.4) : rr(5, 9);
      b.ph = rand() * TAU;
      this.cursor = (i + 1) % MAX_BUBBLES;
      return;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_BUBBLES; i++) {
      const b = this.pool[i];
      if (!b.on) {
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }
      b.age += dt;
      const tiny = b.size < TINY;
      const slowing = Math.exp(-(tiny ? 5.5 : 1.5) * dt);
      const riseSpeed = 0.75 + b.size * 3;
      b.v.y = tiny ? lerp(riseSpeed, b.v.y, slowing) : Math.min(b.v.y + 1.1 * dt, riseSpeed);
      b.v.x *= slowing;
      b.v.z *= slowing;
      b.p.x += (b.v.x + Math.sin(b.age * 7 + b.ph) * 0.12) * dt;
      b.p.y += b.v.y * dt;
      b.p.z += (b.v.z + Math.cos(b.age * 6 + b.ph) * 0.08) * dt;
      if (b.age > b.life || b.p.y > SURFACE_Y) {
        b.on = false;
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }
      this.positions[i * 3] = b.p.x;
      this.positions[i * 3 + 1] = b.p.y;
      this.positions[i * 3 + 2] = b.p.z;
      this.sizes[i] = b.size * (1 + (0.15 * Math.min(b.age, 3)) / 3) * (1 + 0.06 * Math.sin(b.age * 12 + b.ph));
      this.alphas[i] =
        smoothstep(0, 0.15, b.age) *
        (1 - smoothstep(SURFACE_Y - 2, SURFACE_Y, b.p.y)) *
        (1 - smoothstep(b.life - 1, b.life, b.age));
    }
    this.geometry.getAttribute('position').needsUpdate = true;
    this.geometry.getAttribute('aSize').needsUpdate = true;
    this.geometry.getAttribute('aAlpha').needsUpdate = true;
  }
}
