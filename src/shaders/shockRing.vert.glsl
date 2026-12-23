// A camera-facing square per snap; aBurst: xyz centre, w size. aAge runs 0-1.
attribute vec4 aBurst;
attribute float aAge;
varying vec2 vUv2;
varying float vAge;

void main() {
  vUv2 = position.xy * 2.0;
  vAge = aAge;
  vec4 mv = modelViewMatrix * vec4(aBurst.xyz, 1.0);
  mv.xyz *= 1.0 + 0.35 / mv.z; // slide toward the eye, in front of the claw but still lined up with it
  mv.xy += position.xy * 2.0 * aBurst.w;
  gl_Position = projectionMatrix * mv;
}
