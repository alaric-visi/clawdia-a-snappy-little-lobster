# Clawdia the Lobster

A snappy little cartoon lobster living in an interactive 3D aquarium, built with [three.js](https://threejs.org), TypeScript, custom GLSL shaders, and [Vite](https://vite.dev). Everything — including the [Fredoka](https://fontsource.org/fonts/fredoka) font and procedural textures — is bundled locally with zero CDN or network dependencies.

![Clawdia in day mode](docs/screenshots/day-mode.png)

## Screenshots

| Day Mode (Sunbeams & Caustics) | Guard Pose & Claw Snap | Night Mode (Bioluminescence) |
| :---: | :---: | :---: |
| ![Day mode](docs/screenshots/day-mode.png) | ![Guard pose](docs/screenshots/guard-pose.png) | ![Night mode](docs/screenshots/night-mode.png) |

## Interactive Controls

| Input | Action |
| --- | --- |
| **Tap / click Clawdia** | She rears up into a spring-driven guard pose and snaps both claws, one-two. Tap again while she's reared up for another snap and a bounce. |
| **Tap / click open water** | Drops food flakes at the tapped position (`z = 0` plane); Clawdia chases them down, chomps, wiggles, and burps bubbles. |
| **Move pointer** | Adds gentle damped camera parallax (`sx`, `sy`) and makes Clawdia glance toward the cursor. |
| **`Space` / `S` / `P`** | Triggers **Snap claws**. |
| **`F`** | Triggers **Drop food** near Clawdia. |
| **System light/dark mode** | Smoothly blends between day and night palettes. Set `data-theme="light"` or `data-theme="dark"` on `<html>` to force a mode. |
| **`prefers-reduced-motion`** | Halves ambient motion (idle bobbing, wandering speed, camera parallax, and caustic drift), softens the flash of a claw snap and leaves out the camera shake. |

## Technical Architecture

### Rendering & r128 Colour Parity
The aquarium runs on **three.js `^0.187.0`** with a WebGL renderer configured for crisp antialiasing, alpha transparency over the CSS ocean gradient background, and pixel ratio capped at `2` (lower on very large or slow screens; see Performance).

To preserve the exact colour and lighting response originally tuned on three.js r128:
- `src/three-setup.ts` disables global colour management (`ColorManagement.enabled = false`) and must be imported before any `THREE.Color` is constructed.
- `createRenderer()` in `src/app.ts` sets `renderer.outputColorSpace = THREE.LinearSRGBColorSpace` so colours pass through unchanged.
- Light intensities (`HemisphereLight`, key `DirectionalLight`, and rim `DirectionalLight`) are multiplied by `LIGHT_SCALE = Math.PI` in `src/lighting.ts` to compensate for r155+ physical light units.
- The frame loop clamps `dt` to `MAX_STEP = 1 / 20` seconds so backgrounded tabs never teleport physics or particles.

### Performance
The aquarium is built to run on integrated graphics with 8 GB of shared memory. Budgets and measurements are in [docs/GRAPHICS_PLAN.md](docs/GRAPHICS_PLAN.md).
- **Few draw calls**: 18 per frame. Clawdia's whole body is one skinned mesh; kelp, fish and pebbles are instanced; kelp and fish bend on the GPU.
- **Resolution control (`src/quality.ts`)**: the canvas never exceeds 5.2 million pixels. `QualityGovernor` steps the resolution down when frames run slow, and back up if that didn't help.
- **No post-processing**, so there are no extra full-screen buffers.

### Procedural Creature Rig & Behaviour (`src/creature/`)
Clawdia is sculpted in code, facing `+z`. There are no model files.
- **Sculpting (`src/util/sculpt.ts`)**: almost every part is a `loft()`, an oval swept along a curve, with a `carve` function for grooves, ridges and seams.
- **One mesh (`body.ts`)**: `BodyBuilder` fixes each part to a joint and fuses them all into one `SkinnedMesh`, so extra detail adds no draw calls.
- **Parts (`parts/`)**: grooved carapace with rostrum and thorns, 6 overlapping tail plates with paddles and a 5-blade fan, 8 legs, stalked eyes with lids, jaws, and two different claws: a heavy **crusher** with molars and a slim **cutter** with sharp teeth.
- **Shell (`shellMaterial.ts`)**: pores, blotches and freckles from one texture projected along three axes (no UVs), a wet sheen, and freckles that glow at night.
- **Behaviour and posing**: `clawdia.ts` decides what she does; `pose.ts` turns that into joint angles.
- **Spring-Damper Guard Pose**: snapping drives a second-order spring (`K = 78, C = 7.5` rising; `K = 26, C = 9` relaxing). Snapping again adds velocity and extends the hold. As she relaxes she puffs a stream of bubbles.
- **Steering & Feeding**: when not guarding, Clawdia chases the nearest flake by aiming her **mouth**, not her body centre. Eating triggers chomping, a wiggle, a nip of one claw and 4 bubbles.

### The Claw Snap (`src/creature/snap.ts`, `src/world/snapEffects.ts`)
`snapPose(age)` is a pure timeline, so its timing is unit tested:

| Phase | Length | What happens |
| --- | --- | --- |
| Wind-up | 0.17 s | The pincer gapes wide and the arm draws back |
| Strike | 0.045 s | It slams shut, speeding up all the way, as the arm punches forward |
| Recoil | 0.5 s | The pincer chatters once and the arm settles |

When a claw lands, `SnapEffects` sends out a pressure ring, a spark, a spray of tiny bubbles, a flash that lights the sand, rocks, kelp and Clawdia, and a small knock to the camera. The shock also runs through her body, tail and antennae. The second claw follows 0.17 s after the first.

### Custom GLSL Shaders & Terrain Parity (`src/shaders/`, `src/world/`)
- **Extending built-in materials (`extendMaterial.ts`)**: adds GLSL after named three.js shader chunks, and throws if a three.js upgrade removes one.
- **Water light (`waterLight.glsl`)**: caustics baked once at start-up by bending a grid of light rays through a rippled surface. Two drifting layers play over the sand, rocks, kelp and Clawdia. The same code adds the flash of a snap.
- **Seabed sand (`sand.frag.glsl` / `sand.vert.glsl`)**: warped ripples, grain, Clawdia's real shadow plus a soft pool of shade beneath her, and shade where rocks meet the sand.
- **CPU / GPU Dune Parity**: `duneH()` is implemented in both TypeScript (`src/world/terrain.ts`, used for placing rocks, kelp, and clamping Clawdia above the sand) and GLSL (`src/shaders/dune.glsl`, used to displace sand vertices on the GPU). `tests/terrain.test.ts` asserts that both implementations stay mathematically identical.
- **Bubbles & Plankton**: Custom vertex/fragment shaders scale point sprites inversely with viewport height (`pointScale = canvas.height / (2 * view.tanHalf)`) so particles remain physically sized on any screen or DPR.

### Deterministic World Generation (`src/util/random.ts`)
The main layout — rocks, tall kelp, sun rays, plankton, vents and the first fish — pulls sequentially from a single seeded **Park–Miller PRNG** (`INITIAL_SEED = 4021`, multiplier `16807`, modulus `2147483647`).

> **Note**: Because the RNG state is shared, the construction order inside `src/app.ts` determines the exact aquarium layout. Reordering world builders rearranges the scene. Finer details (pebbles, coral, shorter kelp, textures) use their own `createRandom(seed)`, so changing them leaves the layout alone.

### Responsive Camera & Framing (`src/view.ts`)
A `ResizeObserver` triggers `view.resize(width, height)` on any viewport change:
- Dynamically pulls the `PerspectiveCamera` (`fov: 38°`) back to `Math.max(2.5, 2.1 / aspect) / tanHalf`.
- Recomputes visible `halfWidth`, `top`, and Clawdia's `SwimBounds`, refits fog `near`/`far`, rescales the sand plane, and updates shader point-sprite scale uniforms.

### Input & Raycasting (`src/input.ts`)
`PointerInput` distinguishes taps from drags using `TAP_SLOP = 12px` and `TAP_MAX_MS = 700ms`. On tap:
1. Raycasts against a generous bounding sphere (`radius = 1.05`) centred on Clawdia's carapace.
2. If missed, intersects the camera-facing `z = 0` plane and drops food flakes there.
Pointer movement keeps Clawdia glancing toward the cursor for `ACTIVE_FOR = 2.5s` while smoothly damping camera parallax.

### Day / Night Theme System (`src/theme.ts`)
CSS custom properties (`--mode` and `--fog` on `<html>`) drive the 3D scene via a `MutationObserver` and `prefers-color-scheme` listener. `Theme.step(dt)` exponentially damps every colour and scalar uniform between the two looks:

| Parameter | Day | Night |
| --- | --- | --- |
| Sky / Ground Hemisphere | `#c8f5ff` / `#e6cc98` (`0.72`) | `#5277b3` / `#0f1a30` (`0.85`) |
| Key / Rim Directional | `#fff0cf` (`0.85`) / `#a9f2ff` (`0.45`) | `#a9c7ff` (`0.62`) / `#62f1ff` (`0.90`) |
| Sand / Dark Sand | `#e9d3a0` / `#c9ab72` | `#2f3f62` / `#1b2644` |
| Caustics | `#fffbea` (`0.38`) | `#8ec6ff` (`0.26`) |
| Sun Rays | `#ffffff` (`1.0`) | `#7bafff` (`0.5`) |
| Plankton & Twinkle | `#ffffff` (`0.34`, twinkle `0`) | `#7ef9ff` (`1.0`, twinkle `1`) |
| Bioluminescent Shell Glow | `0` | `0.9` (pulsing) |

## Project Layout

```text
index.html                Page markup (title, hint, controls)
docs/screenshots/         README screenshots (day, guard pose, night)
src/
  main.ts                 Entry point: imports styles, bundled font, and starts app
  three-setup.ts          Global three.js colour management setup (imported first)
  app.ts                  Scene assembly, theme wiring, frame loop
  lighting.ts             Sun, sky and rim lights; shadow that follows Clawdia
  quality.ts              Pixel budget and automatic resolution control
  controls.ts             Buttons and keyboard shortcuts
  view.ts                 Responsive camera framing and swim bounds
  input.ts                Pointer tracking, tap/drag filtering, raycasting, parallax
  theme.ts                Day/night palette definitions and CSS-driven blending
  ui.ts                   DOM bindings, dismissible hint, WebGL fallback
  styles.css              Page layout, ocean gradients, CSS theme tokens
  creature/
    clawdia.ts            Steering, feeding, guard-pose spring
    pose.ts               Turns her mood into joint angles
    snap.ts               Claw snap timeline
    model.ts body.ts      Assembles her parts into one skinned mesh
    parts/                Carapace, abdomen, claws, legs, eyes, mouth
    pigments.ts shellMaterial.ts   Shell colours and shader
    antennae.ts           Antennae rebuilt each frame
  world/
    terrain.ts            SAND_Y and CPU duneH() height function
    sand.ts rocks.ts reef.ts pebbles.ts kelp.ts school.ts
    sunRays.ts plankton.ts bubbles.ts vents.ts food.ts
    waterLight.ts         Caustics and snap flash shared by every lit surface
    snapEffects.ts        Pressure ring, spark and bubbles of a snap
    extendMaterial.ts     Adds GLSL to built-in three.js materials
    textures.ts           Textures computed at start-up
  shaders/                GLSL sources
  util/                   Math, noise, sculpting, vertex painting, PRNG, media queries
tests/                    Vitest unit test suites
```

## Getting Started

Requires **Node.js `20.19+` or `22.12+`**.

```bash
npm install
npm run dev        # Vite dev server with HMR at http://localhost:5173
```

| Script | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check (`tsc`) and build a static site into `dist/` |
| `npm run preview` | Serve the production `dist/` build locally |
| `npm run typecheck` | Run TypeScript type checking only |
| `npm test` | Run the Vitest unit test suite |

> `dist/` uses relative asset URLs (`base: './'`), so it can be hosted from any subdirectory on a static server. Because browsers block ES module scripts over `file://`, preview it through an HTTP server such as `npm run preview`.

## Testing

The test suite uses **Vitest** (`environment: 'node'`) and covers **11 files / 57 tests**:
- `tests/food.test.ts` — food flake physics and nearest-flake targeting
- `tests/input.test.ts` — pointer tap/drag classification and depth projection
- `tests/materials.test.ts` — custom shaders fit this version of three.js; snap flash
- `tests/math.test.ts` — `clamp`, `lerp`, `smoothstep`, `damp`, and angle wrapping
- `tests/model.test.ts` — Clawdia's mesh, triangle budget and joints
- `tests/noise.test.ts` — seamless noise and sculpting curves
- `tests/quality.test.ts` — pixel budget and automatic resolution control
- `tests/random.test.ts` — deterministic Park–Miller PRNG sequence checks
- `tests/snap.test.ts` — claw snap timing at any frame rate
- `tests/terrain.test.ts` — CPU (`terrain.ts`) vs GPU (`dune.glsl`) height parity
- `tests/view.test.ts` — responsive camera distance and swim-bound calculations

## License

MIT — see [LICENSE](LICENSE).
