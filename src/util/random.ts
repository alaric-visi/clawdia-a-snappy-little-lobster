/** A seeded source of random numbers. */
export interface Random {
  /** Uniform number in (0, 1). */
  rand(): number;
  /** Uniform number between `min` and `max`. */
  rr(min: number, max: number): number;
}

/** An independent Park–Miller sequence, for details that must not disturb the shared one below. */
export function createRandom(seed: number): Random {
  let state = seed;
  const rand = (): number => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  return { rand, rr: (min, max) => min + (max - min) * rand() };
}

/**
 * The shared sequence. Most of the aquarium draws from it, so the order in
 * which things are built decides where rocks, kelp, rays and plankton end up.
 * Keep the build order in app.ts stable to keep the same scene.
 */
const INITIAL_SEED = 4021;
let shared = createRandom(INITIAL_SEED);

/** Uniform number in (0, 1). */
export const rand = (): number => shared.rand();

/** Uniform number between `min` and `max`. */
export const rr = (min: number, max: number): number => shared.rr(min, max);

/** Restarts the sequence (used by tests). */
export const resetRandom = (value = INITIAL_SEED): void => {
  shared = createRandom(value);
};
