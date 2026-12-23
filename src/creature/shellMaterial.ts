import * as THREE from 'three';
import shellGlsl from '../shaders/shell.glsl?raw';
import { extendMaterial } from '../world/extendMaterial';
import { paintShellDetail } from '../world/textures';
import { litByWater, type WaterLight } from '../world/waterLight';

export interface ShellMaterial {
  material: THREE.MeshStandardMaterial;
  uniforms: {
    /** Strength of the glowing freckles at night. */
    uGlow: { value: number };
    /** What the wet shell reflects from above and below. */
    uSkyLight: { value: THREE.Color };
    uSandLight: { value: THREE.Color };
  };
}

/** Wet lobster shell: pores, blotches, freckles, a glossy coat and light rippling over it. */
export function createShellMaterial(water: WaterLight, anisotropy: number): ShellMaterial {
  const detail = paintShellDetail();
  detail.anisotropy = anisotropy;
  const uniforms = {
    uGlow: { value: 0 },
    uSkyLight: { value: new THREE.Color('#c8f5ff') },
    uSandLight: { value: new THREE.Color('#e6cc98') },
  };
  const lit = litByWater(water, detail, 1.15);
  const material = extendMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), {
    name: 'shell',
    uniforms: { ...lit.uniforms, ...uniforms },
    vertexHead: `${lit.vertexHead}\nattribute vec4 aSurface;\nvarying vec4 vSurface;`,
    fragmentHead: `${lit.fragmentHead}\n${shellGlsl}`,
    vertex: { ...lit.vertex, begin_vertex: 'vSurface = aSurface;' },
    fragment: {
      color_fragment: 'Detail detail = readDetail();\nfloat shelly = smoothstep(0.1, 0.3, vSurface.x);\ndiffuseColor.rgb = shellPigment(diffuseColor.rgb, detail, shelly);',
      roughnessmap_fragment: 'roughnessFactor = vSurface.x * mix(1.0, 1.25 - 0.4 * detail.mottle, shelly);',
      normal_fragment_maps: 'normal = bumpNormal(normal, -vViewPosition, detail.slope, 0.055 * shelly);',
      transmission_fragment: `
        totalEmissiveRadiance += shellLight(normal, normalize(vViewPosition), diffuseColor.rgb, detail);
        totalDiffuse = mix(totalDiffuse, diffuseColor.rgb, vSurface.z);
        totalSpecular *= 1.0 - vSurface.z;
        totalEmissiveRadiance *= 1.0 - vSurface.z;`,
    },
  });
  return { material, uniforms };
}
