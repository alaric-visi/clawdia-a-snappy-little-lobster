import * as THREE from 'three';
import kelpVert from '../shaders/kelp.vert.glsl?raw';
import waterLightGlsl from '../shaders/waterLight.glsl?raw';
import { MOTION } from '../util/env';
import { TAU } from '../util/math';
import { createRandom, rand, rr } from '../util/random';
import { extendMaterial } from './extendMaterial';
import { sandAt } from './terrain';
import type { WaterLight } from './waterLight';

type Colours = readonly [root: string, tip: string];
const GREEN: Colours = ['#2e6b45', '#8fd27a'];
const LIME: Colours = ['#3c7a35', '#b2db63'];
const KELP: Colours = ['#6b4a2b', '#c99d55'];

/** [x, z, height, width, colours] of the tallest blade in each clump. */
const CLUMPS: [number, number, number, number, Colours][] = [
  [-4.1, -2.1, 3.4, 0.32, GREEN], [-4.6, -2.0, 2.6, 0.26, LIME], [-3.7, -2.5, 4.2, 0.3, KELP],
  [3.9, -2.4, 3.0, 0.3, LIME], [4.5, -2.2, 3.9, 0.34, GREEN], [-1.9, -6.8, 4.6, 0.36, KELP],
  [-0.9, -6.9, 3.6, 0.3, GREEN], [3.4, -7.8, 4.2, 0.34, LIME], [-6.4, -5.4, 4.0, 0.34, GREEN],
  [7.1, -5.8, 4.4, 0.36, KELP], [-3.0, 1.6, 2.0, 0.22, LIME], [3.0, 2.6, 1.7, 0.2, GREEN],
];
/** Shorter blades growing around each tall one. */
const SPROUTS = 4;
const SEGS = 34;
const ACROSS = 4;

interface Blade {
  x: number;
  z: number;
  height: number;
  width: number;
  colours: Colours;
  ph: number;
  twist: number;
}

function plantBlades(): Blade[] {
  const tall = CLUMPS.map(([x, z, height, width, colours]) => ({
    x, z, height, width, colours, ph: rand() * TAU, twist: rr(0.6, 1.6),
  }));
  const own = createRandom(6151);
  const sprouts = tall.flatMap((blade) =>
    Array.from({ length: SPROUTS }, () => ({
      ...blade,
      x: blade.x + own.rr(-0.3, 0.3),
      z: blade.z + own.rr(-0.3, 0.2),
      height: blade.height * own.rr(0.25, 0.62),
      width: blade.width * own.rr(0.4, 0.75),
      ph: own.rand() * TAU,
      twist: own.rr(0.4, 1.4),
    })),
  );
  return [...tall, ...sprouts];
}

/** A flat grid from root to tip, shared by every blade; the vertex shader bends it. */
function bladeGeometry(blades: Blade[]): THREE.InstancedBufferGeometry {
  const grid = new THREE.PlaneGeometry(2, 1, ACROSS, SEGS).translate(0, 0.5, 0);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = grid.index;
  geometry.setAttribute('position', grid.getAttribute('position'));
  geometry.setAttribute('normal', grid.getAttribute('normal'));
  const perBlade = (name: string, size: number, values: (b: Blade) => number[]): void => {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(blades.flatMap(values)), size));
  };
  const c = new THREE.Color();
  perBlade('aRoot', 3, (b) => [b.x, sandAt(b.x, b.z) - 0.05, b.z]);
  perBlade('aShape', 4, (b) => [b.height, b.width, b.ph, b.twist]);
  perBlade('aRootColor', 3, (b) => c.set(b.colours[0]).toArray());
  perBlade('aTipColor', 3, (b) => c.set(b.colours[1]).toArray());
  geometry.instanceCount = blades.length;
  return geometry;
}

export interface KelpForest {
  update(t: number): void;
}

/** Clumps of swaying kelp, bent entirely on the GPU in a single draw call. */
export function createKelp(scene: THREE.Scene, water: WaterLight): KelpForest {
  const time = { value: 0 };
  const material = extendMaterial(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 }), {
    name: 'kelp',
    uniforms: { ...water.uniforms, uSwayTime: time, uSway: { value: MOTION } },
    vertexHead: `${kelpVert}\nvarying vec3 vBladeColor;\nvarying vec3 vWorldPos;`,
    fragmentHead: `varying vec2 vBlade;\nvarying vec3 vBladeColor;\nvarying vec3 vWorldPos;\n${waterLightGlsl}`,
    vertex: {
      beginnormal_vertex: `
        float s = position.y;
        vec3 across = kelpAcross(s);
        vec3 along = normalize(kelpSpine(s + 0.02) - kelpSpine(s - 0.02));
        objectNormal = normalize(cross(across, along) + across * position.x * 0.35);`,
      begin_vertex: `
        float ruffle = sin(s * 24.0 + aShape.z * 3.0 + position.x * 1.5 + uSwayTime * 0.8) * 0.3 * position.x * position.x * kelpWidth(s);
        transformed = kelpSpine(s) + across * position.x * kelpWidth(s) + cross(across, along) * ruffle;
        vBlade = position.xy;
        vBladeColor = mix(aRootColor, aTipColor, pow(s, 0.8));
        vWorldPos = transformed;`,
    },
    fragment: {
      color_fragment: `
        float midrib = 1.0 - smoothstep(0.0, 0.14, abs(vBlade.x));
        float veins = 0.5 + 0.5 * sin(vBlade.y * 170.0 - abs(vBlade.x) * 9.0);
        diffuseColor.rgb = vBladeColor * (0.9 + 0.07 * veins * (1.0 - midrib) + 0.16 * midrib);`,
      // Light from behind glows through the thin blade.
      emissivemap_fragment: `
        totalEmissiveRadiance += diffuseColor.rgb * (waterLight(vWorldPos, vec3(0.0, 0.7, 0.0)) * 0.9 + 0.1 * vBlade.y);`,
    },
  });
  const mesh = new THREE.Mesh(bladeGeometry(plantBlades()), material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    update(t) {
      time.value = t;
    },
  };
}
