import * as THREE from 'three';
import { Clawdia } from './creature/clawdia';
import { buildClawdia } from './creature/model';
import { PointerInput } from './input';
import { Theme } from './theme';
import { Hint, showFallback, type Ui } from './ui';
import { COARSE_POINTER, MOTION } from './util/env';
import { clamp } from './util/math';
import { rr } from './util/random';
import { View } from './view';
import { Bubbles } from './world/bubbles';
import { FoodFlakes } from './world/food';
import { createKelp } from './world/kelp';
import { Plankton } from './world/plankton';
import { createRocks } from './world/rocks';
import { createSand } from './world/sand';
import { createSchool } from './world/school';
import { createSunRays } from './world/sunRays';
import { createVents } from './world/vents';

/**
 * three.js r155+ measures light in physical units; the look was tuned with
 * r128's legacy units, where every light was π times brighter in the shader.
 */
const LIGHT_SCALE = Math.PI;
/** Longest step the simulation takes, so a stalled tab doesn't teleport anything. */
const MAX_STEP = 1 / 20;

function createRenderer(): THREE.WebGLRenderer | null {
  try {
    return new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
}

/** Builds the aquarium inside `ui.stage` and starts it running. */
export function startAquarium(ui: Ui): void {
  const renderer = createRenderer();
  if (!renderer) {
    showFallback(ui, 'This little aquarium needs WebGL, which isn’t available in this browser.');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  // Colours are used as-is, with no conversion on output (see three-setup.ts).
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Clawdia, a cartoon lobster, hovering above a sandy seabed');
  ui.stage.insertBefore(canvas, ui.stage.firstChild);

  const scene = new THREE.Scene();
  const fog = new THREE.Fog(0x55b8cf, 9, 34);
  scene.fog = fog;
  const view = new View();

  // Colours and intensities are set from the theme every frame.
  const hemi = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  key.position.set(-3, 8, 6); // sun from the upper left, matching the light rays
  const rim = new THREE.DirectionalLight();
  rim.position.set(5, 2.5, -6);
  scene.add(hemi, key, rim);

  // Built in this order on purpose: each piece draws from the shared seeded
  // random sequence, so reordering them would rearrange the aquarium.
  const sand = createSand(scene);
  createRocks(scene);
  const kelp = createKelp(scene);
  const rays = createSunRays(scene);
  const plankton = new Plankton(scene);
  const bubbles = new Bubbles(scene);
  const vents = createVents(bubbles);
  const school = createSchool(scene);
  const rig = buildClawdia(renderer.capabilities.getMaxAnisotropy());
  scene.add(rig.root);
  const food = new FoodFlakes(scene, bubbles, view);

  // ─── Day / night ────────────────────────────────────────────────────
  const theme = new Theme();
  const rayColor = new THREE.Color();
  const applyLook = (t: number): void => {
    theme.color(hemi.color, 'sky');
    theme.color(hemi.groundColor, 'ground');
    hemi.intensity = theme.value('hemiI') * LIGHT_SCALE;
    theme.color(key.color, 'key');
    key.intensity = theme.value('keyI') * LIGHT_SCALE;
    theme.color(rim.color, 'rim');
    rim.intensity = theme.value('rimI') * LIGHT_SCALE;
    fog.color.copy(theme.fog);

    const u = sand.uniforms;
    theme.color(u.uSand.value, 'sand');
    theme.color(u.uSandDark.value, 'sandDark');
    theme.color(u.uCaustic.value, 'caustic');
    u.uCausticStrength.value = theme.value('causticI');

    rays.update(t, theme.color(rayColor, 'ray'), theme.value('rayI'));

    theme.color(plankton.uniforms.uColor.value, 'snow');
    plankton.uniforms.uOpacity.value = theme.value('snowI');
    plankton.uniforms.uTwinkle.value = theme.value('twinkle');
    theme.color(bubbles.uniforms.uColor.value, 'bubble');

    const glow = theme.value('glow') * (0.7 + 0.3 * Math.sin(t * 1.8));
    rig.shellMaterial.emissiveIntensity = glow;
    rig.clawMaterial.emissiveIntensity = glow * 0.8;

    theme.color(school.bodyMaterial.color, 'small');
    school.tailMaterial.color.copy(school.bodyMaterial.color);
  };
  theme.watch();

  // ─── Layout: keep Clawdia framed on any screen shape ────────────────
  const layout = (): void => {
    const w = Math.max(1, ui.stage.clientWidth);
    const h = Math.max(1, ui.stage.clientHeight);
    renderer.setSize(w, h, false);
    view.resize(w, h);
    fog.near = view.distance + 1.5;
    fog.far = view.distance + 27;
    sand.fitToView(view.distance);
    const pointScale = renderer.domElement.height / (2 * view.tanHalf);
    bubbles.uniforms.uScale.value = pointScale;
    plankton.uniforms.uScale.value = pointScale;
  };
  new ResizeObserver(layout).observe(ui.stage);
  layout();

  // Clawdia starts just off-screen to the left, so she needs the layout first.
  const clawdia = new Clawdia(rig, view, food, bubbles);

  // ─── Input ──────────────────────────────────────────────────────────
  const hint = new Hint(ui.hint, COARSE_POINTER);
  const snap = (): void => {
    hint.dismiss();
    clawdia.snap();
  };
  const feedPoint = new THREE.Vector3();
  const feedNearClawdia = (): void => {
    hint.dismiss();
    const p = clawdia.position;
    food.drop(
      feedPoint.set(p.x + rr(-1.4, 1.4), Math.min(view.top - 0.7, p.y + 1.8), clamp(p.z + rr(-0.2, 0.4), -0.5, 0.6)),
    );
  };

  const pointer = new PointerInput(canvas, view.camera, {
    hitsClawdia: (ray) => clawdia.hitTest(ray),
    onTap: () => hint.dismiss(),
    onTapClawdia: snap,
    onTapWater: (point) => food.drop(point),
  });
  ui.snapButton.addEventListener('click', snap);
  ui.feedButton.addEventListener('click', feedNearClawdia);
  window.addEventListener('keydown', (e) => {
    const tag = e.target instanceof HTMLElement ? e.target.tagName : '';
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'p' || k === 's') {
      e.preventDefault();
      snap();
    } else if (k === 'f') {
      ui.feedButton.click();
    }
  });

  // ─── Per-frame update ───────────────────────────────────────────────
  let time = 0;
  const pointerWorld = new THREE.Vector3();
  const update = (dt: number): void => {
    time += dt;
    const t = time;

    theme.step(dt);
    applyLook(t);

    // gentle parallax toward the pointer
    pointer.update(dt);
    view.aim(pointer.sx, pointer.sy);

    const pointing = pointer.interacting ? pointer.pointAtDepth(clawdia.position.z, pointerWorld) : null;
    clawdia.update(dt, t, pointing);
    const eaten = food.update(dt, clawdia.guarding ? null : clawdia.mouthWorld);
    for (let i = 0; i < eaten; i++) clawdia.eat();

    sand.setShadow(clawdia.position, theme.mode);
    sand.uniforms.uTime.value = t * MOTION;

    kelp.update(t);
    plankton.update(dt, t);
    vents.update(dt);
    bubbles.update(dt);
    school.update(t);
  };

  theme.read();
  applyLook(0);
  let last: number | null = null;
  renderer.setAnimationLoop((now) => {
    const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_STEP);
    last = now;
    update(dt);
    renderer.render(scene, view.camera);
  });
}
