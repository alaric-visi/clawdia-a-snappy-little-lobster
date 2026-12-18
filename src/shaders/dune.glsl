// Height of the sand dunes above SAND_Y. Must match duneH() in src/world/terrain.ts.
float duneH(vec2 p) {
  return 0.16 * sin(p.x * 0.35 + 1.3) * cos(p.y * 0.3)
       + 0.07 * sin(p.x * 0.9 + p.y * 0.6)
       + 0.05 * cos(p.y * 1.1 - p.x * 0.4);
}
