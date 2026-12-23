import * as THREE from 'three';
import { bindControls } from './controls';
import { Clawdia } from './creature/clawdia';
import { buildClawdia } from './creature/model';
import { createShellMaterial } from './creature/shellMaterial';
import { PointerInput } from './input';
import { Lighting } from './lighting';
import { QualityGovernor, pixelRatioFor } from './quality';
import { Theme } from './theme';
import { Hint, showFallback, type Ui } from './ui';
import { COARSE_POINTER, MOTION } from './util/env';
import { clamp } from './util/math';
import { rr } from './util/random';
import { View } from './view';
import { Bubbles } from './world/bubbles';
import { FoodFlakes } from './world/food';
import { createKelp } from './world/kelp';
import { createPebbles } from './world/pebbles';
import { Plankton } from './world/plankton';
import { createRocks } from './world/rocks';
import { createSand } from './world/sand';
import { createSchool } from './world/school';
import { SnapEffects } from './world/snapEffects';
import { createSunRays } from './world/sunRays';
import { paintRockDetail } from './world/textures';
import { createVents } from './world/vents';
import { WaterLight } from './world/waterLight';

/** Longest step the simulation takes, so a stalled tab doesn't teleport anything. */
const MAX_STEP = 1 / 20;
/** Sharper filtering than this costs more than it shows. */
const MAX_ANISOTROPY = 4;

function createRenderer(): THREE.WebGLRenderer | null {
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    // Colours are used as-is, with no conversion on output (see three-setup.ts).
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    return renderer;
  } catch {
    return null;
  }
}

/** Builds everything in the tank. */
function buildTank(scene: THREE.Scene, view: View, anisotropy: number) {
  const water = new WaterLight(anisotropy);
  const rockDetail = paintRockDetail();
  rockDetail.anisotropy = anisotropy;
  const lighting = new Lighting(scene);

  // Built in this order on purpose: each piece draws from the shared seeded
  // random sequence, so reordering them would rearrange the aquarium.
  const sand = createSand(scene, water, rockDetail);
  createRocks(scene, water, rockDetail);
  createPebbles(scene);
  const kelp = createKelp(scene, water);
  const rays = createSunRays(scene);
  const plankton = new Plankton(scene);
  const bubbles = new Bubbles(scene);
  const vents = createVents(bubbles);
  const school = createSchool(scene);
  const shell = createShellMaterial(water, anisotropy);
  const rig = buildClawdia(shell.material);
  scene.add(rig.root);
  const food = new FoodFlakes(scene, bubbles, view);
  const effects = new SnapEffects(scene, { bubbles, water, view });
  return { water, lighting, sand, kelp, rays, plankton, bubbles, vents, school, shell, rig, food, effects };
}

type Tank = ReturnType<typeof buildTank>;

/** Returns a function that recolours the tank for the current blend of day and night. */
function createLook(tank: Tank, theme: Theme, fog: THREE.Fog): (t: number) => void {
  const { water, lighting, sand, rays, plankton, bubbles, school, shell, effects } = tank;
  const rayColor = new THREE.Color();
  return (t) => {
    lighting.apply(theme);
    fog.color.copy(theme.fog);
    theme.color(sand.uniforms.uSand.value, 'sand');
    theme.color(sand.uniforms.uSandDark.value, 'sandDark');
    theme.color(water.uniforms.uCausticColor.value, 'caustic');
    water.uniforms.uCausticStrength.value = theme.value('causticI');

    rays.update(t, theme.color(rayColor, 'ray'), theme.value('rayI'));

    theme.color(plankton.uniforms.uColor.value, 'snow');
    plankton.uniforms.uOpacity.value = theme.value('snowI');
    plankton.uniforms.uTwinkle.value = theme.value('twinkle');
    theme.color(bubbles.uniforms.uColor.value, 'bubble');
    theme.color(effects.ringColor, 'bubble');

    shell.uniforms.uGlow.value = theme.value('glow') * (0.7 + 0.3 * Math.sin(t * 1.8));
    theme.color(shell.uniforms.uSkyLight.value, 'sky').multiplyScalar(theme.value('hemiI'));
    theme.color(shell.uniforms.uSandLight.value, 'ground').multiplyScalar(theme.value('hemiI'));
    theme.color(school.material.color, 'small');
  };
}

/** Builds the aquarium inside `ui.stage` and starts it running. */
export function startAquarium(ui: Ui): void {
  const renderer = createRenderer();
  if (!renderer) {
    showFallback(ui, 'This little aquarium needs WebGL, which isn’t available in this browser.');
    return;
  }
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Clawdia, a cartoon lobster, hovering above a sandy seabed');
  ui.stage.insertBefore(canvas, ui.stage.firstChild);

  const scene = new THREE.Scene();
  const fog = new THREE.Fog(0x55b8cf, 9, 34);
  scene.fog = fog;
  const view = new View();
  const tank = buildTank(scene, view, Math.min(MAX_ANISOTROPY, renderer.capabilities.getMaxAnisotropy()));
  const { food, bubbles, plankton, sand } = tank;
  const theme = new Theme();
  const applyLook = createLook(tank, theme, fog);
  theme.watch();

  // ─── Layout: keep Clawdia framed on any screen shape ────────────────
  const quality = new QualityGovernor();
  const layout = (): void => {
    const w = Math.max(1, ui.stage.clientWidth);
    const h = Math.max(1, ui.stage.clientHeight);
    renderer.setPixelRatio(pixelRatioFor(w, h, window.devicePixelRatio || 1, quality.pixelBudget));
    renderer.setSize(w, h, false);
    view.resize(w, h);
    fog.near = view.distance + 1.5;
    fog.far = view.distance + 27;
    sand.fitToView(view.distance);
    const pointScale = canvas.height / (2 * view.tanHalf);
    bubbles.uniforms.uScale.value = pointScale;
    plankton.uniforms.uScale.value = pointScale;
  };
  new ResizeObserver(layout).observe(ui.stage);
  layout();

  // Clawdia starts just off-screen to the left, so she needs the layout first.
  const clawdia = new Clawdia(tank.rig, { view, food, bubbles, effects: tank.effects });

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
  bindControls(ui, { snap, feed: feedNearClawdia });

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
    view.update(dt);
    view.aim(pointer.sx, pointer.sy);

    const pointing = pointer.interacting ? pointer.pointAtDepth(clawdia.position.z, pointerWorld) : null;
    clawdia.update(dt, t, pointing);
    const eaten = food.update(dt, clawdia.guarding ? null : clawdia.mouthWorld);
    for (let i = 0; i < eaten; i++) clawdia.eat();

    sand.setShadow(clawdia.position, theme.mode);
    tank.lighting.follow(clawdia.position);
    tank.water.update(dt, t * MOTION);
    tank.effects.update(dt);
    tank.kelp.update(t);
    plankton.update(dt, t);
    tank.vents.update(dt);
    bubbles.update(dt);
    tank.school.update(t);
  };

  theme.read();
  applyLook(0);
  let last: number | null = null;
  renderer.setAnimationLoop((now) => {
    const elapsed = last === null ? 0 : now - last;
    last = now;
    if (quality.record(elapsed)) layout();
    update(Math.min(elapsed / 1000, MAX_STEP));
    renderer.render(scene, view.camera);
  });
}
