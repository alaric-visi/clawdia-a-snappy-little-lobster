const matches = (query: string): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;

/** Scales ambient motion: halved for people who ask for reduced motion. */
export const MOTION = matches('(prefers-reduced-motion: reduce)') ? 0.5 : 1;

/** True on touch-first devices, where the hint says "tap" rather than "click". */
export const COARSE_POINTER = matches('(pointer: coarse)');
