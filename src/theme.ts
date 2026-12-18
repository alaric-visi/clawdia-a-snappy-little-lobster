import * as THREE from 'three';
import { damp, lerp } from './util/math';

/** Everything in the scene that changes between the day and night looks. */
interface Look {
  sky: string;
  ground: string;
  hemiI: number;
  key: string;
  keyI: number;
  rim: string;
  rimI: number;
  sand: string;
  sandDark: string;
  caustic: string;
  causticI: number;
  ray: string;
  rayI: number;
  snow: string;
  snowI: number;
  twinkle: number;
  glow: number;
  bubble: string;
  small: string;
}

type KeysOfType<T, V> = { [K in keyof T]: T[K] extends V ? K : never }[keyof T];
export type LookColor = KeysOfType<Look, string>;
export type LookNumber = KeysOfType<Look, number>;

const DAY: Look = {
  sky: '#c8f5ff', ground: '#e6cc98', hemiI: 0.72, key: '#fff0cf', keyI: 0.85, rim: '#a9f2ff', rimI: 0.45,
  sand: '#e9d3a0', sandDark: '#c9ab72', caustic: '#fffbea', causticI: 0.38, ray: '#ffffff', rayI: 1,
  snow: '#ffffff', snowI: 0.34, twinkle: 0, glow: 0, bubble: '#ffffff', small: '#3f86b3',
};

const NIGHT: Look = {
  sky: '#5277b3', ground: '#0f1a30', hemiI: 0.85, key: '#a9c7ff', keyI: 0.62, rim: '#62f1ff', rimI: 0.9,
  sand: '#2f3f62', sandDark: '#1b2644', caustic: '#8ec6ff', causticI: 0.26, ray: '#7bafff', rayI: 0.5,
  snow: '#7ef9ff', snowI: 1, twinkle: 1, glow: 0.9, bubble: '#d4ecff', small: '#2a4f78',
};

const toColors = (look: Look) => {
  const out = {} as Record<LookColor, THREE.Color>;
  for (const [key, value] of Object.entries(look)) {
    if (typeof value === 'string') out[key as LookColor] = new THREE.Color(value);
  }
  return out;
};

/**
 * Blends the scene between its day and night looks. The page's CSS decides
 * which one is wanted (`--mode`, `--fog` on <html>, following the system
 * setting or a `data-theme` attribute) and the scene eases across to match.
 */
export class Theme {
  /** 0 = day, 1 = night; eases toward the wanted mode. */
  mode = 0;
  readonly fog = new THREE.Color('#55b8cf');

  private target = 0;
  private readonly fogTarget = new THREE.Color('#55b8cf');
  private ready = false;
  private readonly day = toColors(DAY);
  private readonly night = toColors(NIGHT);

  /** Reads the wanted look from the page's CSS custom properties. The first read applies it at once. */
  read(): void {
    const cs = getComputedStyle(document.documentElement);
    this.target = (parseFloat(cs.getPropertyValue('--mode')) || 0) > 0.5 ? 1 : 0;
    const fog = cs.getPropertyValue('--fog').trim();
    if (fog) this.fogTarget.set(fog);
    if (!this.ready) {
      this.mode = this.target;
      this.fog.copy(this.fogTarget);
      this.ready = true;
    }
  }

  /** Re-reads the CSS whenever the system theme or the page's theme attributes change. */
  watch(): void {
    const onChange = () => this.read();
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', onChange);
    new MutationObserver(onChange).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'style'],
    });
  }

  step(dt: number): void {
    this.mode = damp(this.mode, this.target, 5, dt);
    this.fog.lerp(this.fogTarget, 1 - Math.exp(-5 * dt));
  }

  /** Writes the current blend of colour `key` into `out`. */
  color(out: THREE.Color, key: LookColor): THREE.Color {
    return out.copy(this.day[key]).lerp(this.night[key], this.mode);
  }

  /** The current blend of number `key`. */
  value(key: LookNumber): number {
    return lerp(DAY[key], NIGHT[key], this.mode);
  }
}
