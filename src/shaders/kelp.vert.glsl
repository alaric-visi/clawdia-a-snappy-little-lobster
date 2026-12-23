// One blade of kelp per instance. position.x runs across the blade (-1 to 1),
// position.y along it from root (0) to tip (1).
attribute vec3 aRoot;
attribute vec4 aShape;     // x: height, y: width, z: sway phase, w: twist
attribute vec3 aRootColor;
attribute vec3 aTipColor;
uniform float uSwayTime;
uniform float uSway;
varying vec2 vBlade;

vec3 kelpSpine(float s) {
  float ph = aShape.z;
  float t = uSwayTime;
  float bend = pow(s, 1.5) * uSway;
  return aRoot + vec3(
    (sin(t * 0.9 + ph + s * 2.4) * 0.42 + sin(t * 0.37 + ph * 2.0) * 0.28) * bend,
    s * aShape.x,
    cos(t * 0.7 + ph + s * 2.0) * 0.25 * bend);
}

vec3 kelpAcross(float s) {
  float angle = aShape.z + s * aShape.w + sin(uSwayTime * 0.5 + aShape.z) * 0.3;
  return vec3(cos(angle), 0.0, sin(angle));
}

float kelpWidth(float s) {
  return aShape.y * 0.5 * pow(max(sin(3.14159 * (0.1 + 0.9 * s)), 0.0), 0.6) * (1.0 + 0.12 * sin(s * 15.0 + aShape.z));
}
