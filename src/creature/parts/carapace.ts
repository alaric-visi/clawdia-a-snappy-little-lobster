import type * as THREE from 'three';
import { smoothstep } from '../../util/math';
import type { BodyBuilder, Finish } from '../body';
import { CREAM, MEMBRANE, SHELL, plain, shellColour, tippedPigment } from '../pigments';
import type { Shade } from '../../util/paint';
import { angleGap, ball, bump, curve, loft, spike } from '../../util/sculpt';

const TOP = Math.PI / 2;
const REAR = -0.5;
const LENGTH = 1.56;

/** Where the neck groove crosses the shell: it sweeps back as it climbs over the top. */
const grooveAt = (angle: number): number => 0.66 - 0.13 * Math.max(0, Math.sin(angle));

/** How far the shell is raised or cut at a point, as a fraction of its radius. */
function relief(s: number, angle: number): number {
  const up = Math.sin(angle);
  const back = smoothstep(-0.25, 0.1, up);
  const neck = -0.075 * bump(s - grooveAt(angle), 0.018) * back;
  const cheek = 0.03 * bump(s - grooveAt(angle) - 0.07, 0.05) * back;
  const spineLine = -0.03 * bump(angleGap(angle, TOP), 0.035) * smoothstep(0.03, 0.1, s) * smoothstep(0.56, 0.48, s);
  const crest = 0.06 * bump(angleGap(angle, TOP), 0.1) * smoothstep(0.66, 0.95, s);
  const browRidges = 0.05 * (bump(angleGap(angle, TOP - 0.6), 0.09) + bump(angleGap(angle, TOP + 0.6), 0.09)) * smoothstep(0.62, 0.72, s);
  const flankRidges = 0.018 * (bump(angleGap(angle, 0.45), 0.07) + bump(angleGap(angle, Math.PI - 0.45), 0.07)) * smoothstep(0.1, 0.2, s) * smoothstep(0.6, 0.5, s);
  const rim = 0.055 * bump(s - 0.045, 0.022) - 0.045 * bump(s - 0.095, 0.02);
  const hem = 0.05 * bump(up + 0.42, 0.09) * smoothstep(0.02, 0.1, s) * smoothstep(0.98, 0.8, s);
  return neck + cheek + spineLine + crest + browRidges + flankRidges + rim * back + hem;
}

/** The grooved, ridged shell over her head and back. */
function carapaceShell(): THREE.BufferGeometry {
  return loft({
    y: curve([[0, -0.01], [0.4, 0.015], [0.8, 0.0], [1, 0.03]]),
    z: (s) => REAR + LENGTH * s,
    rx: curve([[0, 0.34], [0.05, 0.47], [0.3, 0.545], [0.5, 0.53], [0.7, 0.45], [0.85, 0.34], [0.95, 0.2], [1, 0]]),
    ry: curve([[0, 0.3], [0.05, 0.43], [0.3, 0.52], [0.5, 0.51], [0.7, 0.42], [0.85, 0.3], [0.95, 0.17], [1, 0]]),
    carve: (s, angle) => (1 + relief(s, angle)) * (1 - 0.16 * smoothstep(-0.4, -0.75, Math.sin(angle))),
    rings: 84,
    around: 64,
  });
}

const carapaceFinish: Finish = {
  ...SHELL,
  pigment: (out, p, n) => {
    const s = (p.z - REAR) / LENGTH;
    const angle = Math.atan2(p.y, p.x);
    shellColour(out, n.y * 0.55 + (p.y / 0.5) * 0.45);
    // Grime settles in the grooves and wear brightens the ridges.
    const r = relief(s, angle);
    out.multiplyScalar(1 + Math.max(-0.42, Math.min(r * 5, 0.22)));
  },
};

/** Thorns pale to cream away from the shell at `rootZ`. */
const thornPigment = (rootZ: number): Shade => (out, p, n) => {
  shellColour(out, n.y).lerp(CREAM, smoothstep(rootZ + 0.03, rootZ + 0.12, p.z) * 0.85);
};

/** [x, y, z, pitch, yaw, size] of the thorns on her head and shoulders; mirrored on the other side. */
const THORNS: [number, number, number, number, number, number][] = [
  [0.2, 0.33, 0.72, -0.55, 0.3, 1], [0.27, 0.3, 0.56, -0.7, 0.45, 0.8], [0.12, 0.29, 0.9, -0.35, 0.18, 0.8],
  [0.37, 0.12, 0.62, -0.1, 0.8, 0.9], [0.3, -0.1, 0.82, 0.15, 0.7, 0.75], [0.42, 0.02, 0.42, 0, 1.1, 0.7],
];

/** Carapace, rostrum, thorns and the pale underside, all fixed to `body`. */
export function addCarapace(b: BodyBuilder, body: THREE.Bone): void {
  b.add(body, carapaceShell(), carapaceFinish);

  // The rostrum: a toothed blade reaching out between her eyes.
  const rostrum = loft({
    y: curve([[0, 0], [0.5, 0.0], [1, 0.1]]),
    z: (s) => s * 0.66,
    rx: (s) => 0.12 * Math.pow(1 - s, 0.8),
    ry: (s) => 0.13 * Math.pow(1 - s, 0.85),
    rings: 14,
    around: 12,
  });
  b.add(body, rostrum.translate(0, 0.155, 0.74), { ...SHELL, pigment: tippedPigment(1.12, 1.36), freckles: 0 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const tooth = spike(0.018, 0.075, 0.015, 6).rotateY(side * 0.55).rotateX(-0.25);
      b.add(body, tooth.translate(side * (0.058 - i * 0.013), 0.18 + i * 0.012, 1.04 + i * 0.09), {
        ...SHELL, pigment: plain('#ffd49a'), freckles: 0,
      });
    }
    for (const [x, y, z, pitch, yaw, size] of THORNS) {
      const thorn = spike(0.042 * size, 0.17 * size, 0.02).rotateX(pitch).rotateY(side * yaw);
      b.add(body, thorn.translate(side * x, y, z), { ...SHELL, freckles: 0, pigment: thornPigment(z) });
    }
  }

  // Soft underside between the legs.
  b.add(body, ball(0.3, 0.12, 0.52, 10).translate(0, -0.33, 0.25), MEMBRANE);
}
