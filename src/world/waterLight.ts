import * as THREE from 'three';
import waterLightGlsl from '../shaders/waterLight.glsl?raw';
import detailGlsl from '../shaders/detail.glsl?raw';
import { damp } from '../util/math';
import { paintCaustics } from './textures';
import type { MaterialExtension } from './extendMaterial';

/** How quickly the light of a snap fades, per second. */
const FLASH_FADE = 11;

/** The uniforms behind shaders/waterLight.glsl, shared by every material the water lights up. */
export class WaterLight {
  readonly uniforms = {
    uCausticMap: { value: null as THREE.Texture | null },
    uWaterTime: { value: 0 },
    uCausticColor: { value: new THREE.Color('#fffbea') },
    uCausticStrength: { value: 0.4 },
    uFlash: { value: new THREE.Vector4() },
  };

  constructor(anisotropy: number) {
    const map = paintCaustics();
    map.anisotropy = anisotropy;
    this.uniforms.uCausticMap.value = map;
  }

  /** Lights the water around `at` for a moment. */
  flash(at: THREE.Vector3, brightness: number): void {
    this.uniforms.uFlash.value.set(at.x, at.y, at.z, brightness);
  }

  update(dt: number, waterTime: number): void {
    this.uniforms.uWaterTime.value = waterTime;
    const flash = this.uniforms.uFlash.value;
    flash.w = flash.w < 0.004 ? 0 : damp(flash.w, 0, FLASH_FADE, dt);
  }
}

const VARYINGS = 'varying vec3 vWorldPos;\nvarying vec3 vRest;\nvarying vec3 vRestN;';

/** The parts of a material extension needed to use waterLight() and readDetail() in its fragment code. */
export function litByWater(water: WaterLight, detailMap: THREE.Texture, detailScale: number): Required<
  Pick<MaterialExtension, 'uniforms' | 'vertexHead' | 'fragmentHead' | 'vertex'>
> {
  return {
    uniforms: { ...water.uniforms, uDetailMap: { value: detailMap }, uDetailScale: { value: detailScale } },
    vertexHead: VARYINGS,
    fragmentHead: `varying vec3 vWorldPos;\n${waterLightGlsl}\n${detailGlsl}`,
    vertex: {
      project_vertex: 'vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vRest = position; vRestN = normal;',
    },
  };
}
