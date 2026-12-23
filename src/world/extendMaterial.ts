import type * as THREE from 'three';

export interface MaterialExtension {
  /** Names this variant; materials sharing a name share one compiled shader. */
  name: string;
  uniforms: Record<string, THREE.IUniform>;
  /** Declarations placed before main(). */
  vertexHead?: string;
  fragmentHead?: string;
  /** Code to run straight after a named three.js shader chunk. */
  vertex?: Record<string, string>;
  fragment?: Record<string, string>;
}

function insertAfterChunks(source: string, head: string, inserts: Record<string, string>): string {
  let out = source;
  for (const [chunk, code] of Object.entries(inserts)) {
    const include = `#include <${chunk}>`;
    if (!out.includes(include)) throw new Error(`three.js shader has no ${include}`);
    out = out.replace(include, `${include}\n${code}`);
  }
  return `${head}\n${out}`;
}

/** Adds custom GLSL to a built-in three.js material, keeping its lighting, fog and shadows. */
export function extendMaterial<M extends THREE.Material>(material: M, extension: MaterialExtension): M {
  const { name, uniforms, vertexHead = '', fragmentHead = '', vertex = {}, fragment = {} } = extension;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = insertAfterChunks(shader.vertexShader, vertexHead, vertex);
    shader.fragmentShader = insertAfterChunks(shader.fragmentShader, fragmentHead, fragment);
  };
  material.customProgramCacheKey = () => name;
  return material;
}
