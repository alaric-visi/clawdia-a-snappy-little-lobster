// Clawdia's shell. vSurface: x roughness, y freckles, z unlit, w see-through.
varying vec4 vSurface;
uniform float uGlow;
uniform vec3 uSkyLight;
uniform vec3 uSandLight;

vec3 shellPigment(vec3 base, Detail d, float shelly) {
  // Blotches deepen toward red rather than grey, so the shell never looks dirty.
  vec3 blotched = base * mix(vec3(0.84, 0.62, 0.56), vec3(1.1), d.mottle);
  blotched = mix(base, blotched, shelly);
  return mix(blotched, vec3(1.0, 0.89, 0.7), d.pattern * vSurface.y * 0.8);
}

// Everything the standard lights do not cover, in outgoing light.
vec3 shellLight(vec3 n, vec3 toEye, vec3 pigment, Detail d) {
  vec3 worldN = normalize((vec4(n, 0.0) * viewMatrix).xyz);
  vec3 bounce = normalize((vec4(reflect(-toEye, n), 0.0) * viewMatrix).xyz);
  float facing = max(dot(n, toEye), 0.0);

  // A clear wet coat: bright surface above, warm sand below, and a soft glint
  // from the round window of daylight you see when looking up from underwater.
  float fresnel = 0.035 + 0.6 * pow(1.0 - facing, 4.0);
  vec3 around = mix(uSandLight * 0.35, uSkyLight, smoothstep(-0.25, 0.7, bounce.y));
  float window = smoothstep(0.72, 0.93, bounce.y + 0.25 * bounce.z);
  float gloss = 1.0 - smoothstep(0.05, 0.75, vSurface.x);
  vec3 light = around * (fresnel + window * 0.16) * gloss;

  light += pigment * waterLight(vWorldPos, worldN) * 1.35;
  light += pigment * uSkyLight * (vSurface.w * 0.4 * pow(1.0 - abs(worldN.y), 2.0));
  light += vec3(0.27, 0.94, 1.0) * (d.pattern * vSurface.y * uGlow * 1.4);
  return light;
}
