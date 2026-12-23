import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { curve, loft } from '../util/sculpt';
import { MOTION } from '../util/env';
import { TAU, smoothstep } from '../util/math';
import { paint } from '../util/paint';
import { createRandom, rand, rr } from '../util/random';
import { extendMaterial } from './extendMaterial';

/** The first few are placed by the shared random sequence; the rest have their own. */
const LEADERS = 9;
const FOLLOWERS = 13;

interface Fish {
  offset: THREE.Vector3;
  lag: number;
  ph: number;
  size: number;
}

export interface School {
  /** Shared body material, recoloured by the theme. */
  material: THREE.MeshStandardMaterial;
  update(t: number): void;
}

/** A slim fish facing +z, with fins; vertex colours shade it dark above and silver below. */
function fishGeometry(): THREE.BufferGeometry {
  const fin = (points: [number, number][]): THREE.BufferGeometry => {
    const shape = new THREE.ShapeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))));
    shape.deleteAttribute('uv');
    return shape.rotateY(-Math.PI / 2); // drawn as (z, y), so stand it along the body
  };
  const body = loft({
    z: (s) => -0.23 + s * 0.48,
    rx: curve([[0, 0.012], [0.25, 0.035], [0.65, 0.062], [0.88, 0.045], [1, 0.004]]),
    ry: curve([[0, 0.022], [0.25, 0.062], [0.65, 0.096], [0.88, 0.066], [1, 0.006]]),
    rings: 16,
    around: 12,
  });
  const geometry = mergeGeometries([
    body,
    fin([[-0.2, 0], [-0.4, 0.13], [-0.33, 0], [-0.4, -0.13]]),
    fin([[0.1, 0.085], [-0.06, 0.16], [-0.1, 0.06]]),
    fin([[0.02, -0.08], [-0.09, -0.13], [-0.1, -0.05]]),
  ]);
  return paint(geometry, (out, { y, z }) => {
    const eye = Math.hypot(z - 0.17, y - 0.018) < 0.022;
    const stripe = 1 - smoothstep(0.008, 0.022, Math.abs(y - 0.012));
    out.setScalar(eye ? 0.12 : 0.75 + 1.05 * smoothstep(0.04, -0.06, y) + 0.7 * stripe);
  });
}

/** A distant school of small fish circling behind the kelp, drawn in one call. */
export function createSchool(scene: THREE.Scene): School {
  const own = createRandom(8191);
  const fish: Fish[] = Array.from({ length: LEADERS }, (_, i) => ({
    offset: new THREE.Vector3(rr(-0.7, 0.7), rr(-0.45, 0.45), rr(-0.6, 0.6)),
    lag: i * 0.03 + rr(0, 0.02),
    ph: rand() * TAU,
    size: 1,
  }));
  for (let i = 0; i < FOLLOWERS; i++) {
    fish.push({
      offset: new THREE.Vector3(own.rr(-1, 1), own.rr(-0.75, 0.75), own.rr(-1, 1)),
      lag: own.rr(0, 0.42),
      ph: own.rand() * TAU,
      size: own.rr(0.65, 1.05),
    });
  }

  const time = { value: 0 };
  const geometry = fishGeometry();
  geometry.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(fish.map((f) => f.ph)), 1));
  const material = extendMaterial(
    new THREE.MeshStandardMaterial({ color: '#3f86b3', vertexColors: true, roughness: 0.4, metalness: 0.15, side: THREE.DoubleSide }),
    {
      name: 'fish',
      uniforms: { uSwimTime: time },
      vertexHead: 'attribute float aPh;\nuniform float uSwimTime;',
      // The wave grows toward the tail.
      vertex: { begin_vertex: 'float back = 0.25 - position.z;\ntransformed.x += sin(uSwimTime * 11.0 + aPh - back * 7.0) * 0.22 * back * back;' },
    },
  );
  const mesh = new THREE.InstancedMesh(geometry, material, fish.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const place = new THREE.Object3D();
  return {
    material,
    update(t) {
      time.value = t;
      fish.forEach((f, i) => {
        const a = t * 0.11 * MOTION - f.lag;
        const x = 12.5 * Math.cos(a) + f.offset.x;
        const z = -12 + 3.5 * Math.sin(a) + f.offset.z;
        const y = 1.7 + 0.5 * Math.sin(a * 1.7) + f.offset.y + Math.sin(t * 2 + f.ph) * 0.05;
        place.position.set(x, y, z);
        place.scale.setScalar(f.size);
        place.lookAt(x - 12.5 * Math.sin(a), y + 0.085 * Math.cos(a * 1.7), z + 3.5 * Math.cos(a));
        place.updateMatrix();
        mesh.setMatrixAt(i, place.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
