// waterLight() is prepended from waterLight.glsl (see src/world/sand.ts).
#include <common>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform vec3 uSand;
uniform vec3 uSandDark;
uniform sampler2D uGrain;     // the rock detail texture; b holds smooth noise
uniform sampler2D uGround;    // soft shade where rocks meet the sand
uniform vec4 uGroundArea;     // xy: corner, zw: 1 / size of the area uGround covers
uniform vec4 uShadow;         // xy: centre on the sand (x, z), z: strength, w: radius
uniform vec3 uLightDir;
uniform vec2 uFade;           // view depth where the sand fades out
uniform vec2 uDetail;         // view depth where grain and ripples fade out
varying vec3 vWorld;
varying vec3 vN;
varying float vDepth;

float hash1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 p = vWorld.xz;
  float detail = 1.0 - smoothstep(uDetail.x, uDetail.y, vDepth);
  vec4 broad = texture2D(uGrain, p * 0.07);
  vec4 fine = texture2D(uGrain, p * 0.55 + 0.3);

  // Wind-like ripples: a warped wave, gentle on one side and steep on the other.
  vec2 across = normalize(vec2(0.35, 1.0));
  float phase = dot(p, across) * 15.0 + broad.b * 16.0 + fine.b * 1.6;
  float patches = smoothstep(0.38, 0.62, texture2D(uGrain, p * 0.045 + 0.6).b);
  float ripple = detail * mix(0.25, 1.0, patches);
  float crest = sin(phase + 0.45 * sin(phase));
  vec3 n = normalize(vN);
  n = normalize(n - vec3(across.x, 0.0, across.y) * cos(phase + 0.45 * sin(phase)) * 0.17 * ripple
                  - vec3(fine.r - 0.5, 0.0, fine.g - 0.5) * 0.5 * detail);

  vec3 col = mix(uSandDark, uSand, clamp(broad.b * 0.75 + fine.b * 0.45 + crest * 0.13 * ripple - 0.1, 0.0, 1.0));
  col *= 1.0 + (hash1(floor(p * 130.0)) - 0.5) * 0.13 * detail * detail;
  col *= 0.62 + 0.48 * max(dot(n, uLightDir), 0.0);

  // Clawdia's real shadow, plus a soft pool of shade that tightens as she nears the sand.
  float blocked = 1.0 - getShadowMask();
  float pool = uShadow.z * (1.0 - smoothstep(0.0, uShadow.w, length(p - uShadow.xy)));
  float shade = clamp(blocked * 0.42 + pool * 0.45, 0.0, 0.6);
  float contact = texture2D(uGround, (p - uGroundArea.xy) * uGroundArea.zw).r;

  col += col * waterLight(vWorld, n) * 1.9 * (1.0 - shade * 1.5);
  col *= (1.0 - shade) * (1.0 - 0.6 * contact);
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
  gl_FragColor.a = 1.0 - smoothstep(uFade.x, uFade.y, vDepth);
}
