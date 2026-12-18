/**
 * A seeded Park–Miller generator. The whole aquarium draws from this one
 * sequence, so the order in which things are built decides where rocks,
 * kelp, rays, plankton and Clawdia's speckles end up. Keep the build order
 * in app.ts stable to keep the same scene.
 */
const INITIAL_SEED = 4021;
let seed = INITIAL_SEED;

/** Uniform number in (0, 1). */
export const rand = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Uniform number between `min` and `max`. */
export const rr = (min: number, max: number): number => min + (max - min) * rand();

/** Restarts the sequence (used by tests). */
export const resetRandom = (value = INITIAL_SEED): void => {
  seed = value;
};
