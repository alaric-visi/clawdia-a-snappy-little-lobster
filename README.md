# Clawdia the Lobster

A snappy little cartoon lobster living in an interactive 3D aquarium, built with [three.js](https://threejs.org), TypeScript, custom GLSL shaders, and [Vite](https://vite.dev). Everything — including the [Fredoka](https://fontsource.org/fonts/fredoka) font and procedural shell/sunbeam textures — is bundled locally with zero CDN or network dependencies.

![Clawdia in day mode](docs/screenshots/day-mode.png)

## Screenshots

| Day Mode (Sunbeams & Caustics) | Guard Pose & Claw Snap | Night Mode (Bioluminescence) |
| :---: | :---: | :---: |
| ![Day mode](docs/screenshots/day-mode.png) | ![Guard pose](docs/screenshots/guard-pose.png) | ![Night mode](docs/screenshots/night-mode.png) |

## Interactive Controls

| Input | Action |
| --- | --- |
| **Tap / click Clawdia** | She rears up into a spring-driven guard pose and snaps her claws. Tap again while she's reared up for a double-snap bounce. |
| **Tap / click open water** | Drops food flakes at the tapped position (`z = 0` plane); Clawdia chases them down, chomps, wiggles, and burps bubbles. |
| **Move pointer** | Adds gentle damped camera parallax (`sx`, `sy`) and makes Clawdia glance toward the cursor. |
| **`Space` / `S` / `P`** | Triggers **Snap claws**. |
| **`F`** | Triggers **Drop food** near Clawdia. |
| **System light/dark mode** | Smoothly blends between day and night palettes. Set `data-theme="light"` or `data-theme="dark"` on `<html>` to force a mode. |
| **`prefers-reduced-motion`** | Halves ambient motion (idle bobbing, wandering speed, camera parallax, and caustic drift). |

## Technical Architecture

### Rendering & r128 Colour Parity
The aquarium runs on **three.js `^0.187.0`** with a WebGL renderer configured for crisp antialiasing, alpha transparency over the CSS ocean gradient background, and pixel ratio capped at `2`.

To preserve the exact colour and lighting response originally tuned on three.js r128:
- `src/three-setup.ts` disables global colour management (`ColorManagement.enabled = false`) and must be imported before any `THREE.Color` is constructed.
- `src/app.ts` sets `renderer.outputColorSpace = THREE.LinearSRGBColorSpace` so colours pass through unchanged.
- Light intensities (`HemisphereLight`, key `DirectionalLight`, and rim `DirectionalLight`) are multiplied by `LIGHT_SCALE = Math.PI` to compensate for r155+ physical light units.
- The frame loop clamps `dt` to `MAX_STEP = 1 / 20` seconds so backgrounded tabs never teleport physics or particles.

### Procedural Creature Rig & Behaviour (`src/creature/`)
Clawdia is assembled procedurally in `model.ts` (facing `+z`) from sculpted primitives and animated every frame in `clawdia.ts`:
- **Carapace**: A `SphereGeometry(1, 56, 40)` deformed with `smoothstep` to narrow toward the rostrum, flatten underneath, and carve shoulder ridges.
- **Hierarchy**: `root` (world yaw/pitch/roll, `YXZ` order) → `bob` (idle sway & happy wiggle) → `core` (guard pose rear-up & scale puff).
- **Articulated Parts**: 6 overlapping abdomen plates, 5-blade tail fan, asymmetric claws (right crusher `1.12×`, left ripper `0.96×`) with movable dactyl pincers, 8 two-segment walking legs with phase-offset paddling, stalked eyes with specular glint meshes, articulated mandibles, and 4 tube antennae (`antennae.ts`) rebuilt each frame.
- **Shell Materials**: Painted on 2D canvases (`src/world/textures.ts`) producing both diffuse (`map`) and bioluminescent speckle (`emissiveMap`) textures driven by the night theme's pulsing `glow` value.
- **Spring-Damper Guard Pose**: Snapping drives a second-order spring (`K = 78, C = 7.5` rising; `K = 26, C = 9` relaxing). Double-snapping adds velocity (`alertV += 3.0`) and extends hold time. On relaxation, a `deflate` timer puffs a stream of mouth bubbles.
- **Steering & Feeding**: When not guarding, Clawdia chases the nearest flake by aiming her **mouth** (`mouthWorld`), not her body centre. Eating triggers jaw chomping, happy wiggle, and 4 celebratory bubbles.

### Custom GLSL Shaders & Terrain Parity (`src/shaders/`, `src/world/`)
- **Seabed Sand (`sand.frag.glsl` / `sand.vert.glsl`)**: Computes layered value-noise sand mottling, fine screen-space grain, directional diffuse shading, a soft dynamic contact shadow directly under Clawdia (`uShadow`), exponential fog, and view-depth fade-out.
- **Dual-Layer Voronoi Caustics**: Two counter-drifting animated Voronoi cell-edge fields warped by low-frequency noise (`caustic()`), masked by both depth detail fade and Clawdia's shadow.
- **CPU / GPU Dune Parity**: `duneH()` is implemented in both TypeScript (`src/world/terrain.ts`, used for placing rocks, kelp, and clamping Clawdia above the sand) and GLSL (`src/shaders/dune.glsl`, used to displace sand vertices on the GPU). `tests/terrain.test.ts` asserts that both implementations stay mathematically identical.
- **Bubbles & Plankton**: Custom vertex/fragment shaders scale point sprites inversely with viewport height (`pointScale = canvas.height / (2 * view.tanHalf)`) so particles remain physically sized on any screen or DPR.

### Deterministic World Generation (`src/util/random.ts`)
Every procedural placement — rocks, kelp strands, sun rays, plankton, vents, fish school, and Clawdia's shell speckles — pulls sequentially from a single seeded **Park–Miller PRNG** (`INITIAL_SEED = 4021`, multiplier `16807`, modulus `2147483647`).

> **Note**: Because the RNG state is shared, the construction order inside `src/app.ts` determines the exact aquarium layout. Reordering world builders rearranges the scene.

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
  app.ts                  Scene assembly, lighting, theme wiring, frame loop
  view.ts                 Responsive camera framing and swim bounds
  input.ts                Pointer tracking, tap/drag filtering, raycasting, parallax
  theme.ts                Day/night palette definitions and CSS-driven blending
  ui.ts                   DOM bindings, dismissible hint, WebGL fallback
  styles.css              Page layout, ocean gradients, CSS theme tokens
  creature/
    model.ts              Procedural lobster meshes and articulated rig
    antennae.ts           Dynamic tube antennae rebuilt each frame
    clawdia.ts            Steering, feeding, guard-pose spring, idle animations
  world/
    terrain.ts            SAND_Y and CPU duneH() height function
    sand.ts               Seabed mesh, caustic uniforms, contact shadow
    rocks.ts kelp.ts sunRays.ts plankton.ts bubbles.ts vents.ts school.ts food.ts
    textures.ts           2D-canvas painted shell diffuse, glow, and sunbeam maps
  shaders/                GLSL sources for sand, dunes, bubbles, and plankton
  util/                   Math damping helpers, Park–Miller PRNG, media-query flags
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

The test suite uses **Vitest** (`environment: 'node'`) and covers **6 files / 24 tests**:
- `tests/food.test.ts` — food flake physics and nearest-flake targeting
- `tests/input.test.ts` — pointer tap/drag classification and depth projection
- `tests/math.test.ts` — `clamp`, `lerp`, `smoothstep`, `damp`, and angle wrapping
- `tests/random.test.ts` — deterministic Park–Miller PRNG sequence checks
- `tests/terrain.test.ts` — CPU (`terrain.ts`) vs GPU (`dune.glsl`) height parity
- `tests/view.test.ts` — responsive camera distance and swim-bound calculations

## License

MIT — see [LICENSE](LICENSE).
