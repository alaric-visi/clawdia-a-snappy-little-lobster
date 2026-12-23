// A bubble drawn procedurally: a bright rim with a hint of rainbow, a window
// highlight, a smaller reflection opposite it, and a faint fill.
uniform vec3 uColor;
varying float vA;

void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r = length(uv);
  if (r > 1.0 || vA <= 0.0) discard;
  float rim = smoothstep(0.6, 0.92, r) * (1.0 - smoothstep(0.92, 1.0, r));
  float highlight = 1.0 - smoothstep(0.0, 0.3, length((uv - vec2(-0.34, -0.36)) * vec2(1.0, 1.25)));
  float glow = smoothstep(0.35, 0.8, r) * (1.0 - smoothstep(0.8, 0.95, r)) * smoothstep(0.2, 0.9, dot(uv, vec2(0.7, 0.7)));
  float a = clamp(rim * 0.8 + highlight * 0.95 + glow * 0.45 + 0.1 * (1.0 - r), 0.0, 1.0);
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + r * 1.3 + uv.y * 0.4));
  gl_FragColor = vec4(mix(uColor, uColor * (0.75 + 0.5 * film), 0.45 * rim), a * vA);
}
