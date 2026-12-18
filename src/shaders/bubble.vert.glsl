attribute float aSize;
attribute float aAlpha;
uniform float uScale;
varying float vA;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(-mv.z, 0.1);
  vA = aAlpha;
}
