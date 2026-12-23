import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createShellMaterial } from '../src/creature/shellMaterial';
import { extendMaterial } from '../src/world/extendMaterial';
import { createKelp } from '../src/world/kelp';
import { createRocks } from '../src/world/rocks';
import { createSchool } from '../src/world/school';
import { WaterLight } from '../src/world/waterLight';

/** Runs a material's shader edits against three.js's real source, as the renderer would. */
function compile(material: THREE.Material) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return shader;
}

describe('extendMaterial', () => {
  it('fails loudly if a three.js upgrade removes a chunk we rely on', () => {
    const material = extendMaterial(new THREE.MeshStandardMaterial(), { name: 'x', uniforms: {}, fragment: { no_such_chunk: '' } });
    expect(() => compile(material)).toThrow(/no_such_chunk/);
  });
});

describe('the tank’s materials', () => {
  const water = new WaterLight(1);
  const scene = new THREE.Scene();
  createRocks(scene, water, new THREE.Texture());
  createKelp(scene, water);
  createSchool(scene);
  const materials = scene.children.map((c) => (c as THREE.Mesh).material as THREE.Material);
  materials.push(createShellMaterial(water, 1).material);

  it('all fit this version of three.js, each under its own name', () => {
    materials.forEach(compile);
    expect(new Set(materials.map((m) => m.customProgramCacheKey())).size).toBe(materials.length);
  });

  it('share one set of water uniforms, so a snap lights everything at once', () => {
    water.flash(new THREE.Vector3(1, 2, 3), 0.8);
    const lit = materials.map(compile).filter((s) => 'uFlash' in s.uniforms);
    expect(lit).toHaveLength(3);
    for (const { uniforms } of lit) expect((uniforms as typeof water.uniforms).uFlash.value.w).toBe(0.8);
  });
});

describe('WaterLight', () => {
  it('fades a flash to exactly zero, so the shader can skip it', () => {
    const water = new WaterLight(1);
    water.flash(new THREE.Vector3(), 1);
    for (let i = 0; i < 90; i++) water.update(1 / 60, 0);
    expect(water.uniforms.uFlash.value.w).toBe(0);
  });
});
