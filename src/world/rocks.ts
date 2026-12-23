import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, lerp, smoothstep } from '../util/math';
import { noise3 } from '../util/noise';
import { paint } from '../util/paint';
import { rr } from '../util/random';
import { extendMaterial } from './extendMaterial';
import { reefGeometry } from './reef';
import { sandAt } from './terrain';
import { litByWater, type WaterLight } from './waterLight';

const BASE = new THREE.Color('#7d8b8f');
const WARM = new THREE.Color('#94897b');
const DARK = new THREE.Color('#465560');
const MOSS = new THREE.Color('#6f9150');

/** [x, z, radius, scaleX, scaleY, scaleZ] */
export const ROCKS: readonly (readonly [number, number, number, number, number, number])[] = [
  [-4.6, -2.8, 1.1, 1.4, 0.75, 1.1], [-3.3, -3.7, 0.55, 1.2, 0.8, 1], [4.4, -3.0, 0.9, 1.3, 0.8, 1],
  [5.5, -2.1, 0.45, 1.2, 0.75, 1.1], [-1.4, -7.6, 1.4, 1.5, 0.7, 1.2], [2.8, -8.6, 1.0, 1.3, 0.8, 1],
  [-7.0, -6.2, 1.2, 1.3, 0.8, 1.1], [7.6, -6.6, 1.3, 1.2, 0.85, 1],
  [-2.6, 0.8, 0.22, 1.3, 0.7, 1], [2.3, 0.4, 0.28, 1.2, 0.7, 1.1], [3.1, 1.2, 0.16, 1.2, 0.8, 1],
  [-1.4, 3.4, 0.3, 1.3, 0.7, 1], [1.2, 4.6, 0.36, 1.2, 0.7, 1.2], [-3.2, 5.3, 0.42, 1.3, 0.75, 1],
];

/** A weathered boulder: broad lumps, then ledges and chips. */
function rockGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const detail = radius > 0.5 ? 44 : 26;
  const sphere = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.66));
  sphere.deleteAttribute('uv');
  sphere.deleteAttribute('normal');
  const geo = mergeVertices(sphere); // no seam, so the shading runs all the way round
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const lumps =
      Math.sin(v.x * 2.1 + seed) * Math.cos(v.y * 2.7 - seed * 0.7) * 0.5 +
      Math.sin(v.z * 3.3 + v.x * 1.7 + seed * 1.3) * 0.3;
    const k = seed * 10;
    const ledge = Math.abs(noise3(v.x * 2.3 + k, v.y * 3.4, v.z * 2.3, 5) - 0.5) * 2;
    const chips = noise3(v.x * 6 + k, v.y * 7, v.z * 6, 9) - 0.5;
    v.multiplyScalar(radius * (1 + 0.2 * lumps - 0.13 * Math.pow(1 - ledge, 3) + 0.07 * chips));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Colours a placed rock: dark and damp near the sand, moss where light falls from above. */
function paintRock(geo: THREE.BufferGeometry, seed: number): THREE.BufferGeometry {
  return paint(geo, (out, { x, y, z }, n) => {
    const patch = noise3(x * 2.2, y * 2.2, z * 2.2, 21);
    const nearSand = smoothstep(0.35, 0, y - sandAt(x, z));
    out
      .copy(BASE)
      .lerp(WARM, 0.5 * noise3(x * 1.1 + seed, y * 3, z * 1.1, 33))
      .lerp(DARK, smoothstep(0.2, -0.6, n.y))
      .lerp(MOSS, smoothstep(0.35, 0.85, n.y + (patch - 0.5) * 0.9) * 0.75)
      .multiplyScalar(lerp(1, 0.62, nearSand));
  });
}

/** Mossy boulders, coral, sponges, starfish and shells, all in one mesh. */
export function createRocks(scene: THREE.Scene, water: WaterLight, detailMap: THREE.Texture): void {
  const placement = new THREE.Object3D();
  const rocks = ROCKS.map(([x, z, r, sx, sy, sz], i) => {
    placement.scale.set(sx, sy, sz);
    placement.rotation.y = rr(0, TAU);
    placement.position.set(x, sandAt(x, z) + r * sy * 0.25, z);
    placement.updateMatrix();
    return paintRock(rockGeometry(r, i * 1.7 + 0.3).applyMatrix4(placement.matrix), i);
  });
  const lit = litByWater(water, detailMap, 0.62);
  const material = extendMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
    ...lit,
    name: 'rock',
    fragment: {
      color_fragment: 'Detail detail = readDetail();\ndiffuseColor.rgb *= mix(0.72, 1.24, detail.mottle) * (1.0 - 0.3 * detail.pattern);',
      normal_fragment_maps: 'normal = bumpNormal(normal, -vViewPosition, detail.slope, 0.16);',
      emissivemap_fragment: 'totalEmissiveRadiance += diffuseColor.rgb * waterLight(vWorldPos, normalize((vec4(normal, 0.0) * viewMatrix).xyz));',
    },
  });
  const mesh = new THREE.Mesh(mergeGeometries([...rocks, reefGeometry()]), material);
  mesh.receiveShadow = true;
  scene.add(mesh);
}
