import * as THREE from 'three';
import duneGlsl from '../shaders/dune.glsl?raw';
import sandFrag from '../shaders/sand.frag.glsl?raw';
import sandVert from '../shaders/sand.vert.glsl?raw';
import waterLightGlsl from '../shaders/waterLight.glsl?raw';
import { clamp, lerp, smoothstep } from '../util/math';
import { ROCKS } from './rocks';
import { SAND_Y, sandAt } from './terrain';
import type { WaterLight } from './waterLight';

/** The square of sand, in world units, that has shade baked around its rocks. */
const GROUND = { x: -12, z: -13, size: 24 };

/** Soft shade where each rock meets the sand, seen from above. */
function paintGroundShade(): THREE.DataTexture {
  const N = 128;
  const data = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = GROUND.x + ((i + 0.5) / N) * GROUND.size;
      const z = GROUND.z + ((j + 0.5) / N) * GROUND.size;
      let light = 1;
      for (const [rx, rz, r, sx, , sz] of ROCKS) {
        const reach = r * Math.max(sx, sz);
        const d = Math.hypot(x - rx - reach * 0.12, z - rz + reach * 0.15);
        light *= 1 - 0.95 * smoothstep(reach * 1.55, reach * 0.8, d);
      }
      data[j * N + i] = Math.round(255 * (1 - light));
    }
  }
  const texture = new THREE.DataTexture(data, N, N, THREE.RedFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const makeUniforms = () => ({
  ...THREE.UniformsUtils.clone(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights])),
  uSand: { value: new THREE.Color('#edd9a8') },
  uSandDark: { value: new THREE.Color('#d0b47c') },
  uGround: { value: paintGroundShade() },
  uGroundArea: { value: new THREE.Vector4(GROUND.x, GROUND.z, 1 / GROUND.size, 1 / GROUND.size) },
  uShadow: { value: new THREE.Vector4(0, 0, 0, 1) },
  uLightDir: { value: new THREE.Vector3(-0.3, 1, 0.45).normalize() },
  uFade: { value: new THREE.Vector2(14, 40) },
  uDetail: { value: new THREE.Vector2(11, 26) },
});

export type SandUniforms = ReturnType<typeof makeUniforms>;

export interface Sand {
  uniforms: SandUniforms;
  /** Pushes the far fade and detail fade out with the camera distance. */
  fitToView(cameraDistance: number): void;
  /** Soft shade under a swimmer at `position`; `night` (0–1) lightens it. */
  setShadow(position: THREE.Vector3, night: number): void;
}

/** Rolling, rippled sand with caustics playing over it, drawn by a custom shader. */
export function createSand(scene: THREE.Scene, water: WaterLight, grain: THREE.Texture): Sand {
  const geometry = new THREE.PlaneGeometry(90, 90, 110, 110);
  geometry.rotateX(-Math.PI / 2);
  const uniforms = makeUniforms();
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, ...water.uniforms, uGrain: { value: grain } },
    vertexShader: `${duneGlsl}\n${sandVert}`,
    fragmentShader: `${waterLightGlsl}\n${sandFrag}`,
    fog: true,
    lights: true,
    transparent: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = SAND_Y;
  mesh.receiveShadow = true;
  mesh.renderOrder = -1; // draw before other see-through things so fins never punch holes in it
  scene.add(mesh);

  return {
    uniforms,
    fitToView(cameraDistance) {
      uniforms.uFade.value.set(cameraDistance + 7, cameraDistance + 32);
      uniforms.uDetail.value.set(cameraDistance + 4, cameraDistance + 19);
    },
    setShadow(position, night) {
      const height = Math.max(0, position.y - sandAt(position.x, position.z));
      uniforms.uShadow.value.set(
        position.x + height * 0.1,
        position.z - height * 0.14,
        clamp(0.55 - height * 0.1, 0.16, 0.5) * lerp(1, 0.55, night),
        1.15 + height * 0.2,
      );
    },
  };
}
