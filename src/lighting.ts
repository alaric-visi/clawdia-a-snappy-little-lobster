import * as THREE from 'three';
import type { Theme } from './theme';

/**
 * three.js r155+ measures light in physical units; the look was tuned with
 * r128's legacy units, where every light was π times brighter in the shader.
 */
const LIGHT_SCALE = Math.PI;
/** Direction to the sun: upper left, matching the light rays. */
const TO_SUN = new THREE.Vector3(-3, 8, 6);
const SHADOW_SIZE = 1024;
/** Half the width of the area the shadow map covers; just enough for Clawdia with her claws out. */
const SHADOW_REACH = 2.1;

/** Sky light, sun and cool back light, with a small shadow map that follows Clawdia around. */
export class Lighting {
  private readonly hemi = new THREE.HemisphereLight();
  private readonly sun = new THREE.DirectionalLight();
  private readonly rim = new THREE.DirectionalLight();

  constructor(scene: THREE.Scene) {
    this.rim.position.set(5, 2.5, -6);
    const { shadow } = this.sun;
    this.sun.castShadow = true;
    shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    shadow.radius = 4.5;
    shadow.bias = -0.002;
    shadow.normalBias = 0.03;
    Object.assign(shadow.camera, {
      left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 4, far: 20,
    });
    scene.add(this.hemi, this.sun, this.sun.target, this.rim);
  }

  /** Keeps Clawdia in the middle of the shadow map. */
  follow(position: THREE.Vector3): void {
    this.sun.target.position.copy(position);
    this.sun.position.copy(position).add(TO_SUN);
  }

  apply(theme: Theme): void {
    theme.color(this.hemi.color, 'sky');
    theme.color(this.hemi.groundColor, 'ground');
    this.hemi.intensity = theme.value('hemiI') * LIGHT_SCALE;
    theme.color(this.sun.color, 'key');
    this.sun.intensity = theme.value('keyI') * LIGHT_SCALE;
    theme.color(this.rim.color, 'rim');
    this.rim.intensity = theme.value('rimI') * LIGHT_SCALE;
  }
}
