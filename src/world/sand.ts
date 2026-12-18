import * as THREE from 'three';
import duneGlsl from '../shaders/dune.glsl?raw';
import sandFrag from '../shaders/sand.frag.glsl?raw';
import sandVert from '../shaders/sand.vert.glsl?raw';
import { clamp, lerp } from '../util/math';
import { SAND_Y, sandAt } from './terrain';

const makeUniforms = () => ({
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  uTime: { value: 0 },
  uSand: { value: new THREE.Color('#edd9a8') },
  uSandDark: { value: new THREE.Color('#d0b47c') },
  uCaustic: { value: new THREE.Color('#fffbea') },
  uCausticStrength: { value: 0.6 },
  uShadow: { value: new THREE.Vector4(0, 0, 0, 1) },
  uLightDir: { value: new THREE.Vector3(-0.3, 1, 0.45).normalize() },
  uFade: { value: new THREE.Vector2(14, 40) },
  uDetail: { value: new THREE.Vector2(11, 26) },
});

export type SandUniforms = ReturnType<typeof makeUniforms>;

export interface Sand {
  mesh: THREE.Mesh;
  uniforms: SandUniforms;
  /** Pushes the far fade and detail fade out with the camera distance. */
  fitToView(cameraDistance: number): void;
  /** Soft shadow under a swimmer at `position`; `night` (0–1) lightens it. */
  setShadow(position: THREE.Vector3, night: number): void;
}

/** Rolling sand with animated caustics, drawn by a custom shader. */
export function createSand(scene: THREE.Scene): Sand {
  const geometry = new THREE.PlaneGeometry(90, 90, 180, 180);
  geometry.rotateX(-Math.PI / 2);
  const uniforms = makeUniforms();
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `${duneGlsl}\n${sandVert}`,
    fragmentShader: sandFrag,
    fog: true,
    transparent: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = SAND_Y;
  mesh.renderOrder = -1; // draw before other see-through things so fins never punch holes in it
  scene.add(mesh);

  return {
    mesh,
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
