import { describe, expect, it } from 'vitest';
import { View } from '../src/view';

describe('View framing', () => {
  const shapes: [string, number, number][] = [
    ['wide desktop', 2560, 1080],
    ['laptop', 1440, 900],
    ['tablet', 768, 1024],
    ['phone', 390, 844],
  ];

  it.each(shapes)('fits the scene on a %s screen', (_name, w, h) => {
    const view = new View();
    view.resize(w, h);
    const halfHeight = view.distance * view.tanHalf;
    // At least 2.5 units above and below the look point, and 2.1 either side of it.
    expect(halfHeight).toBeGreaterThanOrEqual(2.5 - 1e-9);
    expect(view.halfWidth).toBeGreaterThanOrEqual(2.1 - 1e-9);
    expect(view.camera.aspect).toBeCloseTo(w / h);
    // Clawdia's wander box stays on screen.
    expect(view.bounds.x).toBeLessThan(view.halfWidth);
    expect(view.bounds.yMax).toBeLessThan(view.top);
    expect(view.bounds.yMin).toBeLessThan(view.bounds.yMax);
  });

  it('backs the camera off on narrow screens', () => {
    const wide = new View();
    wide.resize(1600, 900);
    const narrow = new View();
    narrow.resize(390, 844);
    expect(narrow.distance).toBeGreaterThan(wide.distance);
  });
});
