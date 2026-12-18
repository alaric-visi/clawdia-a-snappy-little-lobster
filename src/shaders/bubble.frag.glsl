// A bubble drawn procedurally: a bright rim, a highlight and a faint fill.
uniform vec3 uColor;
varying float vA;

void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r = length(uv);
  if (r > 1.0 || vA <= 0.0) discard;
  float rim = smoothstep(0.62, 0.92, r) * (1.0 - smoothstep(0.92, 1.0, r));
  float hl = 1.0 - smoothstep(0.0, 0.3, length(uv - vec2(-0.34, -0.36)));
  float a = clamp(rim * 0.85 + hl * 0.95 + 0.12 * (1.0 - r), 0.0, 1.0);
  gl_FragColor = vec4(uColor, a * vA);
}
