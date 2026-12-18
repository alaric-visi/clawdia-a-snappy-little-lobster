import * as THREE from 'three';
import planktonFrag from '../shaders/plankton.frag.glsl?raw';
import planktonVert from '../shaders/plankton.vert.glsl?raw';
import { MOTION } from '../util/env';
import { rand, rr } from '../util/random';
import { SAND_Y } from './terrain';

const COUNT = 360;

/** Drifting specks of "marine snow" that twinkle like plankton at night. */
export class Plankton {
  readonly uniforms = {
    uTime: { value: 0 },
    uScale: { value: 300 },
    uColor: { value: new THREE.Color('#ffffff') },
    uOpacity: { value: 0.34 },
    uTwinkle: { value: 0 },
  };

  private readonly geometry = new THREE.BufferGeometry();
  private readonly positions = new Float32Array(COUNT * 3);
  private readonly phases = new Float32Array(COUNT);

  constructor(scene: THREE.Scene) {
    const sizes = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      this.positions[i * 3] = rr(-16, 16);
      this.positions[i * 3 + 1] = rr(SAND_Y, 8);
      this.positions[i * 3 + 2] = rr(-16, 7);
      sizes[i] = rr(0.025, 0.07);
      this.phases[i] = rand();
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPh', new THREE.BufferAttribute(this.phases, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: planktonVert,
      fragmentShader: planktonFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(this.geometry, material);
    points.frustumCulled = false;
    scene.add(points);
  }

  update(dt: number, t: number): void {
    const p = this.positions;
    for (let i = 0; i < COUNT; i++) {
      const ph = this.phases[i];
      let y = p[i * 3 + 1] - (0.04 + 0.05 * ph) * dt * MOTION;
      p[i * 3] += Math.sin(t * 0.25 + ph * 20) * 0.06 * dt * MOTION;
      if (y < SAND_Y) y += 10.3;
      p[i * 3 + 1] = y;
    }
    this.geometry.getAttribute('position').needsUpdate = true;
    this.uniforms.uTime.value = t;
  }
}
