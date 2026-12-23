import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { smoothstep } from '../util/math';
import { type Shade, paint } from '../util/paint';

export interface Finish {
  /** Colours the part, in the part's own space. */
  pigment: Shade;
  roughness: number;
  /** How strongly pale freckles show on upward faces (0–1). They glow at night. */
  freckles?: number;
  /** 1 for things that ignore lighting, like the glints in her eyes. */
  unlit?: number;
  /** How much light shines through (0–1), for thin fins. */
  thin?: number;
}

type Triple = readonly [number, number, number];

interface JointOptions {
  at?: Triple;
  turn?: Triple;
  order?: THREE.EulerOrder;
  scale?: number;
}

/**
 * Collects sculpted parts, each fixed to a joint, and fuses them into a single
 * skinned mesh. Moving a joint moves its parts, yet the whole creature is one
 * draw call however many parts it has.
 */
export class BodyBuilder {
  private readonly root: THREE.Object3D;
  private readonly joints: THREE.Bone[] = [];
  private readonly parts: THREE.BufferGeometry[] = [];

  /** `root` must still be untransformed; joints are added beneath it. */
  constructor(root: THREE.Object3D) {
    this.root = root;
  }

  joint(parent: THREE.Object3D, { at = [0, 0, 0], turn = [0, 0, 0], order = 'XYZ', scale = 1 }: JointOptions = {}): THREE.Bone {
    const bone = new THREE.Bone();
    bone.position.set(...at);
    bone.rotation.set(...turn, order);
    bone.scale.setScalar(scale);
    parent.add(bone);
    this.joints.push(bone);
    return bone;
  }

  /** Fixes `geometry` (in the joint's own space) to `joint`. */
  add(joint: THREE.Bone, geometry: THREE.BufferGeometry, finish: Finish): void {
    const g = geometry.index ? geometry.clone() : geometry;
    g.deleteAttribute('uv');
    paint(g, finish.pigment);

    // Bake the joint's rest pose in, so the shell pattern flows over the assembled body.
    joint.updateWorldMatrix(true, false);
    g.applyMatrix4(joint.matrixWorld);

    const normal = g.getAttribute('normal');
    const { count } = normal;
    const surface = new Float32Array(count * 4);
    const skinIndex = new Uint16Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    const bone = this.joints.indexOf(joint);
    for (let i = 0; i < count; i++) {
      const freckles = (finish.freckles ?? 0) * smoothstep(-0.15, 0.35, normal.getY(i));
      surface.set([finish.roughness, freckles, finish.unlit ?? 0, finish.thin ?? 0], i * 4);
      skinIndex[i * 4] = bone;
      skinWeight[i * 4] = 1;
    }
    g.setAttribute('aSurface', new THREE.BufferAttribute(surface, 4));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    this.parts.push(g);
  }

  /** Fuses everything added so far and attaches it to the root. */
  build(material: THREE.Material): THREE.SkinnedMesh {
    const geometry = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    const mesh = new THREE.SkinnedMesh(geometry, material);
    this.root.add(mesh);
    mesh.bind(new THREE.Skeleton(this.joints));
    mesh.frustumCulled = false; // always in view, and skinned bounds are slow to work out
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
