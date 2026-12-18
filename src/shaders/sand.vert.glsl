// duneH() is prepended from dune.glsl (see src/world/sand.ts).
varying vec3 vWorld;
varying vec3 vN;
varying float vDepth;
#include <fog_pars_vertex>

void main() {
  vec3 p = position;
  p.y += duneH(p.xz);
  float e = 0.06;
  float hx = duneH(p.xz + vec2(e, 0.0)) - duneH(p.xz - vec2(e, 0.0));
  float hz = duneH(p.xz + vec2(0.0, e)) - duneH(p.xz - vec2(0.0, e));
  vN = normalize(vec3(-hx, 2.0 * e, -hz));
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  vDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
