import * as THREE from 'three';
import { lerp, smoothstep } from '../util/math';
import { paintShell } from '../world/textures';
import { Antennae } from './antennae';

export interface ClawRig {
  root: THREE.Group;
  hand: THREE.Group;
  /** The moving finger of the pincer. */
  dactyl: THREE.Group;
  side: number;
  /** Rest rotation of the arm. */
  base: { x: number; y: number; z: number };
  ph: number;
}

export interface LegRig {
  hip: THREE.Group;
  up: THREE.Group;
  low: THREE.Group;
  side: number;
  ph: number;
  /** Rest rotations of the upper and lower segments. */
  upZ: number;
  lowZ: number;
}

export interface JawRig {
  mesh: THREE.Mesh;
  side: number;
}

/** Every part of Clawdia that moves, so the behaviour code can pose her. */
export interface ClawdiaRig {
  /** Positioned and turned in the world. */
  root: THREE.Group;
  /** Idle bobbing. */
  bob: THREE.Group;
  /** The whole body; scales and rears up for the guard pose. */
  core: THREE.Group;
  carapace: THREE.Mesh;
  abdomen: THREE.Mesh[];
  tail: THREE.Group;
  claws: ClawRig[];
  legs: LegRig[];
  mouth: THREE.Group;
  jaws: JawRig[];
  antennae: Antennae;
  /** Shell materials, whose night glow the theme drives. */
  shellMaterial: THREE.MeshStandardMaterial;
  clawMaterial: THREE.MeshStandardMaterial;
}

/** The carapace: a sphere narrowed toward the head, flattened underneath, with shoulder ridges. */
function carapaceGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 56, 40);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const front = smoothstep(-0.2, 1, v.z);
    v.x *= 1 - 0.32 * front; // narrows toward the head
    v.y *= 1 - 0.2 * front;
    if (v.y < 0) v.y *= 0.82; // flatter underside
    v.y += 0.03 * Math.cos(v.x * 3.0) * smoothstep(0.2, 0.9, v.y); // shoulder ridges
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Builds Clawdia, a stylised lobster: carapace, segmented abdomen, fan tail,
 * two claws, eight walking legs, stalked eyes and long whipping antennae.
 * She faces +z.
 */
export function buildClawdia(anisotropy: number): ClawdiaRig {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const bob = new THREE.Group();
  root.add(bob);
  const core = new THREE.Group();
  core.scale.setScalar(0.78);
  bob.add(core);

  const unitSphere = new THREE.SphereGeometry(1, 24, 16);

  const shell = paintShell(anisotropy);
  const shellMaterial = new THREE.MeshStandardMaterial({
    map: shell.map,
    emissiveMap: shell.glow,
    emissive: 0x46f0ff,
    emissiveIntensity: 0,
    roughness: 0.48,
    metalness: 0.06,
  });
  const clawMaterial = new THREE.MeshStandardMaterial({
    map: shell.map,
    color: 0xffd9c2,
    emissiveMap: shell.glow,
    emissive: 0x46f0ff,
    emissiveIntensity: 0,
    roughness: 0.42,
    metalness: 0.08,
  });
  const limbMaterial = new THREE.MeshStandardMaterial({ color: '#c2452a', roughness: 0.55 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: '#2b120c', roughness: 0.35 });
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: '#120806', roughness: 0.12, metalness: 0.1 });
  const shineMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // ── carapace
  const carapace = new THREE.Mesh(carapaceGeometry(), shellMaterial);
  carapace.scale.set(0.54, 0.52, 0.8);
  carapace.position.set(0, 0, 0.3);
  core.add(carapace);

  // rostrum (the spike between the eyes) plus a few small spines
  const rostrumGeometry = new THREE.ConeGeometry(0.055, 0.34, 8);
  rostrumGeometry.rotateX(Math.PI / 2);
  const rostrum = new THREE.Mesh(rostrumGeometry, shellMaterial);
  rostrum.position.set(0, 0.2, 1.04);
  rostrum.rotation.x = -0.16;
  core.add(rostrum);

  const spineGeometry = new THREE.ConeGeometry(0.045, 0.2, 7);
  spineGeometry.translate(0, 0.1, 0);
  const spines: [number, number, number, number, number, number][] = [
    [-0.2, 0.34, 0.72, -0.5, -0.7, 0.5], [0.2, 0.34, 0.72, -0.5, 0.7, 0.5],
    [-0.36, 0.1, 0.34, 0.0, -1.2, 0.2], [0.36, 0.1, 0.34, 0.0, 1.2, 0.2],
    [-0.3, -0.18, 0.6, 0.5, -1.0, 0.4], [0.3, -0.18, 0.6, 0.5, 1.0, 0.4],
  ];
  for (const [x, y, z, rx, rz, ry] of spines) {
    const m = new THREE.Mesh(spineGeometry, shellMaterial);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    core.add(m);
  }

  // ── abdomen: six overlapping plates
  const abdomen: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const seg = new THREE.Mesh(unitSphere, shellMaterial);
    seg.scale.set(lerp(0.5, 0.27, t), lerp(0.4, 0.22, t), 0.145);
    seg.position.set(0, -0.02 - t * 0.14, -0.42 - i * 0.18);
    core.add(seg);
    abdomen.push(seg);
  }

  // ── tail fan
  const tail = new THREE.Group();
  tail.position.set(0, -0.16, -1.36);
  core.add(tail);
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.4;
    const blade = new THREE.Mesh(unitSphere, shellMaterial);
    blade.scale.set(0.125, 0.028, i === 0 ? 0.4 : 0.34);
    blade.position.set(Math.sin(a) * 0.26, -0.02 - Math.abs(i) * 0.012, -Math.cos(a) * 0.26);
    blade.rotation.set(0.12, -a, 0);
    tail.add(blade);
  }

  // ── claws
  const buildClaw = (side: number, size: number): ClawRig => {
    const clawRoot = new THREE.Group();
    clawRoot.rotation.order = 'YXZ';
    clawRoot.position.set(side * 0.34, -0.1, 0.54);
    const base = { x: 0.12, y: side * 0.66, z: side * 0.2 };
    clawRoot.rotation.set(base.x, base.y, base.z);
    clawRoot.scale.setScalar(size);
    core.add(clawRoot);

    const armGeometry = new THREE.CylinderGeometry(0.115, 0.085, 0.44, 8, 1);
    armGeometry.rotateX(Math.PI / 2);
    armGeometry.translate(0, 0, 0.22);
    clawRoot.add(new THREE.Mesh(armGeometry, limbMaterial));

    const hand = new THREE.Group();
    hand.position.z = 0.44;
    clawRoot.add(hand);

    const palm = new THREE.Mesh(unitSphere, clawMaterial);
    palm.scale.set(0.17, 0.21, 0.3);
    palm.position.set(0, 0.02, 0.2);
    hand.add(palm);

    const fixedGeometry = new THREE.ConeGeometry(0.062, 0.3, 8);
    fixedGeometry.rotateX(Math.PI / 2);
    fixedGeometry.translate(0, 0, 0.15);
    const fixed = new THREE.Mesh(fixedGeometry, clawMaterial);
    fixed.position.set(0, -0.07, 0.4);
    fixed.rotation.x = 0.1;
    hand.add(fixed);

    const dactyl = new THREE.Group();
    dactyl.position.set(0, 0.06, 0.34);
    hand.add(dactyl);
    const dactylGeometry = new THREE.ConeGeometry(0.055, 0.3, 8);
    dactylGeometry.rotateX(Math.PI / 2);
    dactylGeometry.translate(0, 0, 0.15);
    const dactylMesh = new THREE.Mesh(dactylGeometry, clawMaterial);
    dactylMesh.position.set(0, 0.02, 0);
    dactylMesh.rotation.x = 0.14;
    dactyl.add(dactylMesh);

    return { root: clawRoot, hand, dactyl, side, base, ph: side > 0 ? 0 : 1.3 };
  };
  const claws = [buildClaw(-1, 0.96), buildClaw(1, 1.12)]; // the right claw is the crusher

  // ── walking legs
  const legSegmentGeometry = new THREE.CylinderGeometry(0.036, 0.045, 1, 6, 1);
  legSegmentGeometry.translate(0, 0.5, 0);
  const legs: LegRig[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.3, -0.2, 0.52 - i * 0.26);
      hip.rotation.x = (1.5 - i) * 0.16;
      core.add(hip);

      const up = new THREE.Group();
      const upZ = -side * (Math.PI / 2 + 0.42);
      up.rotation.z = upZ;
      hip.add(up);
      const upMesh = new THREE.Mesh(legSegmentGeometry, limbMaterial);
      upMesh.scale.set(1, 0.34, 1);
      up.add(upMesh);

      const low = new THREE.Group();
      low.position.y = 0.34;
      const lowZ = -side * 1.05;
      low.rotation.z = lowZ;
      up.add(low);
      const lowMesh = new THREE.Mesh(legSegmentGeometry, limbMaterial);
      lowMesh.scale.set(0.7, 0.3, 0.7);
      low.add(lowMesh);

      legs.push({ hip, up, low, side, ph: i * 1.1 + (side > 0 ? 0 : 0.7), upZ, lowZ });
    }
  }

  // ── eyes on stalks
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    g.position.set(side * 0.2, 0.26, 0.84);
    g.rotation.set(-0.22, side * 0.42, 0);
    core.add(g);

    const stalkGeometry = new THREE.CylinderGeometry(0.032, 0.045, 0.16, 8);
    stalkGeometry.rotateX(Math.PI / 2);
    stalkGeometry.translate(0, 0, 0.08);
    g.add(new THREE.Mesh(stalkGeometry, limbMaterial));

    const ball = new THREE.Mesh(unitSphere, eyeMaterial);
    ball.scale.setScalar(0.095);
    ball.position.z = 0.17;
    g.add(ball);

    const shine = new THREE.Mesh(unitSphere, shineMaterial);
    shine.scale.setScalar(0.026);
    shine.position.set(-0.03 * side, 0.045, 0.235);
    g.add(shine);
    const glint = new THREE.Mesh(unitSphere, shineMaterial);
    glint.scale.setScalar(0.013);
    glint.position.set(0.032 * side, -0.03, 0.245);
    g.add(glint);
  }

  // ── mandibles
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.2, 0.86);
  core.add(mouth);
  const jaws: JawRig[] = [];
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(unitSphere, darkMaterial);
    mesh.scale.set(0.055, 0.085, 0.05);
    mesh.position.set(side * 0.045, 0, 0);
    mouth.add(mesh);
    jaws.push({ mesh, side });
  }

  // ── antennae: two long, two short
  const antennae = new Antennae(core);
  antennae.add(-1, true, new THREE.Vector3(-0.18, 0.12, 0.96));
  antennae.add(1, true, new THREE.Vector3(0.18, 0.12, 0.96));
  antennae.add(-1, false, new THREE.Vector3(-0.1, 0.02, 1.0));
  antennae.add(1, false, new THREE.Vector3(0.1, 0.02, 1.0));

  return { root, bob, core, carapace, abdomen, tail, claws, legs, mouth, jaws, antennae, shellMaterial, clawMaterial };
}
