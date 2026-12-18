uniform vec3 uColor;
uniform float uOpacity;
varying float vA;

void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(uv, uv);
  if (r2 > 1.0) discard;
  gl_FragColor = vec4(uColor, exp(-r2 * 3.5) * vA * uOpacity);
}
