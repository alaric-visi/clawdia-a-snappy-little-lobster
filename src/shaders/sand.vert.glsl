// duneH() is prepended from dune.glsl (see src/world/sand.ts).
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vWorld;
varying vec3 vN;
varying float vDepth;

void main() {
  vec3 p = position;
  p.y += duneH(p.xz);
  float e = 0.06;
  float hx = duneH(p.xz + vec2(e, 0.0)) - duneH(p.xz - vec2(e, 0.0));
  float hz = duneH(p.xz + vec2(0.0, e)) - duneH(p.xz - vec2(0.0, e));
  vN = normalize(vec3(-hx, 2.0 * e, -hz));
  vec4 worldPosition = modelMatrix * vec4(p, 1.0);
  vWorld = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition;
  vDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
  vec3 transformedNormal = (viewMatrix * vec4(vN, 0.0)).xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}
