import * as THREE from 'three';
import ringFrag from '../shaders/shockRing.frag.glsl?raw';
import ringVert from '../shaders/shockRing.vert.glsl?raw';
import { MOTION } from '../util/env';
import { TAU } from '../util/math';
import { createRandom } from '../util/random';
import type { View } from '../view';
import type { Bubbles } from './bubbles';
import type { WaterLight } from './waterLight';

const MAX_RINGS = 6;
const RING_SECONDS = 0.55;
/** Snaps weaker than this only puff a few bubbles. */
const FULL_SNAP = 0.7;

const { rr } = createRandom(515);
const at = new THREE.Vector3();

/** What a claw snap does to the water: a pressure ring, a flash, a spray of tiny bubbles and a nudge to the camera. */
export class SnapEffects {
  readonly ringColor = new THREE.Color('#e8fbff');

  private readonly bubbles: Bubbles;
  private readonly water: WaterLight;
  private readonly view: View;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly bursts = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 4), 4);
  private readonly ages = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS).fill(1), 1);
  private next = 0;

  constructor(scene: THREE.Scene, { bubbles, water, view }: { bubbles: Bubbles; water: WaterLight; view: View }) {
    this.bubbles = bubbles;
    this.water = water;
    this.view = view;
    const plane = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('aBurst', this.bursts);
    geometry.setAttribute('aAge', this.ages);
    geometry.instanceCount = MAX_RINGS;
    const material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: this.ringColor } },
      vertexShader: ringVert,
      fragmentShader: ringFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false; // costs nothing until she snaps
    scene.add(this.mesh);
  }

  /** A claw snapped shut at `tip`, facing `forward`; `power` is 1 for a full snap. */
  burst(tip: THREE.Vector3, forward: THREE.Vector3, power: number): void {
    this.spray(tip, forward, power);
    if (power < FULL_SNAP) return;
    this.bursts.setXYZW(this.next, tip.x, tip.y, tip.z, 0.85 * power);
    this.ages.setX(this.next, 0);
    this.bursts.needsUpdate = true;
    this.next = (this.next + 1) % MAX_RINGS;
    this.mesh.visible = true;
    // Softer for people who ask for less motion.
    this.water.flash(tip, 0.9 * power * MOTION);
    this.view.jolt(power);
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    let alive = false;
    for (let i = 0; i < MAX_RINGS; i++) {
      const age = Math.min(1, this.ages.getX(i) + dt / RING_SECONDS);
      this.ages.setX(i, age);
      alive ||= age < 1;
    }
    this.ages.needsUpdate = true;
    this.mesh.visible = alive;
  }

  /** Tiny bubbles torn out of the water: a ring sideways and a jet straight ahead. */
  private spray(tip: THREE.Vector3, forward: THREE.Vector3, power: number): void {
    const count = Math.round(26 * power);
    for (let i = 0; i < count; i++) {
      const jet = i % 3 === 0;
      const angle = rr(0, TAU);
      const speed = rr(1.2, 3.4) * power;
      const out = jet ? 0.25 : 1;
      const ahead = jet ? 1.5 : 0.2;
      const across = Math.cos(angle) * speed * out;
      at.copy(tip).addScaledVector(forward, rr(0, 0.05));
      this.bubbles.spawn(
        at,
        rr(0.01, 0.026),
        forward.z * across + forward.x * speed * ahead,
        Math.sin(angle) * speed * out + forward.y * speed * ahead,
        -forward.x * across + forward.z * speed * ahead,
      );
    }
    for (let i = 0; i < 4 * power; i++) this.bubbles.spawn(tip, rr(0.04, 0.075), rr(-0.4, 0.4), 0.2, rr(-0.4, 0.4));
  }
}
