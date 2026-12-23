# Graphics upgrade plan

Goal: much more visual detail, above all on Clawdia and her claw snap, while
running better than before on a computer with 8 GB of memory.

## Where we started

Measured on an 8 GB Apple M1 at 2880×1800 (a 1440×900 window on a Retina screen).

| | Before |
| --- | --- |
| Time per frame | 11.2 ms (27 ms on a slower run; see Results) |
| Draw calls | 103 |
| Triangles | 108,000 |
| Textures | 5.4 MB |

The GPU is the limit. In tests run back to back, turning off the sand's animated
Voronoi caustics alone cut the frame time in half.

## Budgets

| | Budget | Why |
| --- | --- | --- |
| Frame time | under 16.7 ms on the test machine | 60 fps |
| Draw calls | under 50 | Cheap for weak CPUs and drivers |
| Triangles | under 250,000, shadows included | Easy for integrated graphics |
| Textures | under 12 MB | Integrated graphics share the 8 GB |
| Canvas | at most 5.2 million pixels | A 5K screen would otherwise need three times as much |
| Post-processing passes | none | Each needs more full-screen buffers |

## Steps

1. **Pay for it first.** Bake the caustics into one small tiling texture and
   sample it twice. Merge meshes, move kelp and fish animation to the GPU, cap the
   canvas size, and lower resolution automatically if frames run slow.
2. **Clawdia.** Resculpt every part: grooved carapace, overlapping tail plates,
   ribbed tail fan, swimmerets, jointed legs, eyes that follow you, long banded
   antennae, and two different claws (a heavy crusher and a slim cutter, with
   teeth). The whole body becomes one skinned mesh, so the added detail costs one
   draw call. One shared detail texture gives pores, mottling and freckles.
3. **Claw snap.** Replace the sine-wave wobble with a real strike: wind up, hold,
   snap shut in a few hundredths of a second, recoil. Each hit sends out a pressure ring, a
   burst of tiny bubbles, a brief flash and a jolt through her body.
4. **The tank.** Caustics that also play over Clawdia and the rocks, a real
   shadow, rippled sand, textured rocks, coral, pebbles, fuller kelp and better fish.
5. **Check.** Unit tests, before and after pictures, and the same measurements.

## Refactoring that goes with it

| Problem | Fix |
| --- | --- |
| `Clawdia.update()` is one 190-line method | Split deciding, moving and posing |
| `buildClawdia()` is one 210-line function | One file per group of body parts |
| `startAquarium()` mixes setup, theme, input and the frame loop | Extract theme lighting and controls |
| Kelp and antennae recompute normals on the CPU every frame | Work them out directly |
| Snap timing is tangled up with posing | Separate, tested timeline |

## Results

Same computer and window size. Frame times are typical (median) values from four
runs of each version, alternating between the two.

| | Before | After | Budget |
| --- | --- | --- | --- |
| Time per frame, idle | 11.2 ms | 9.1 ms | 16.7 ms |
| Time per frame, snapping | 11.4 ms | 9.1 ms | 16.7 ms |
| Draw calls | 103 | 18 | 50 |
| Triangles, shadows included | 108,000 | 249,500 | 250,000 |
| Textures | 5.4 MB | 6.1 MB | 12 MB |
| JavaScript memory | 16 MB | 21 MB | |

This computer's graphics speed varies between sessions: the old version measured
27 ms in one and 11 ms in another. Only compare numbers taken in
alternating runs. Triangles are at the limit, so new detail must replace old.
