// Light that the water adds to anything in the tank: rippling caustics and the
// brief flash of a claw snap. Shared by the sand, rocks, kelp and Clawdia.
uniform sampler2D uCausticMap;
uniform float uWaterTime;
uniform vec3 uCausticColor;
uniform float uCausticStrength;
uniform vec4 uFlash;       // xyz: where the snap happened, w: brightness

// Two drifting layers of one baked pattern. Keeping the darker of the two makes
// the bright web split and rejoin the way real caustics do.
float causticAt(vec2 p) {
  vec2 q = p * 0.23;
  float a = texture2D(uCausticMap, q + uWaterTime * vec2(0.013, 0.008)).r;
  float b = texture2D(uCausticMap, q * 1.31 + vec2(0.37, 0.11) - uWaterTime * vec2(0.009, -0.014)).r;
  return min(a, b) * 1.7;
}

// Extra light arriving at `world` on a surface facing `n`; multiply by its colour.
vec3 waterLight(vec3 world, vec3 n) {
  vec2 alongSun = world.xz + world.y * vec2(0.375, -0.75);
  vec3 light = uCausticColor * (causticAt(alongSun) * uCausticStrength * smoothstep(-0.1, 0.8, n.y));
  if (uFlash.w > 0.0) {
    vec3 toFlash = uFlash.xyz - world;
    float d2 = dot(toFlash, toFlash);
    light += vec3(0.75, 0.95, 1.0) * (uFlash.w * (0.35 + 0.65 * max(dot(n, toFlash) / sqrt(d2 + 1e-4), 0.0)) / (1.0 + 5.0 * d2));
  }
  return light;
}
