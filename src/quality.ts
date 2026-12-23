/** The most pixels drawn at each quality level, best first. */
export const PIXEL_BUDGETS = [5_200_000, 3_600_000, 2_400_000, 1_500_000] as const;
/** Never sharper than this many pixels per CSS pixel. */
const MAX_PIXEL_RATIO = 2;

/** Frames slower than this on average (ms) mean the computer is struggling. */
const SLOW_MS = 22;
/** Frames longer than this are pauses (a hidden tab, a sleeping laptop), not slow drawing. */
const PAUSE_MS = 250;
/** Frames ignored at the start, while shaders compile and textures upload. */
const WARM_UP = 60;
/** Frames averaged before each decision. */
const WINDOW = 80;
/** Dropping a level must speed frames up by at least this factor to be worth the blur. */
const WORTHWHILE = 0.92;

/** The pixel ratio that keeps a `width` × `height` canvas (in CSS pixels) within a pixel budget. */
export function pixelRatioFor(width: number, height: number, deviceRatio: number, budget: number): number {
  return Math.min(deviceRatio, MAX_PIXEL_RATIO, Math.sqrt(budget / (width * height)));
}

/**
 * Watches frame times and steps the resolution down when they lag. If a step
 * does not help, something else is holding frames back (a 30 Hz display, a
 * power-saving mode), so it steps back up and leaves things alone.
 */
export class QualityGovernor {
  level = 0;

  private warmUp = WARM_UP;
  private frames = 0;
  private total = 0;
  /** Average before the last step down, while waiting to see whether it helped. */
  private before: number | null = null;
  private settled = false;

  get pixelBudget(): number {
    return PIXEL_BUDGETS[this.level];
  }

  /** Records one frame's duration. Returns true when the level has changed. */
  record(ms: number): boolean {
    if (this.settled || ms <= 0 || ms > PAUSE_MS) return false;
    if (this.warmUp > 0) {
      this.warmUp--;
      return false;
    }
    this.total += ms;
    if (++this.frames < WINDOW) return false;
    const average = this.total / this.frames;
    this.frames = this.total = 0;
    return this.judge(average);
  }

  private judge(average: number): boolean {
    if (this.before !== null && average > this.before * WORTHWHILE) {
      this.level--;
      this.settled = true;
      return true;
    }
    this.before = null;
    if (average < SLOW_MS || this.level === PIXEL_BUDGETS.length - 1) return false;
    this.before = average;
    this.level++;
    return true;
  }
}
