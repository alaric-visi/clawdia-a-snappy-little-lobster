// The pressure wave of a claw snap: a thin bright front racing outward, a faint
// echo behind it, and a spark with short rays where the pincers met.
uniform vec3 uColor;
varying vec2 vUv2;
varying float vAge;

void main() {
  float r = length(vUv2);
  if (r > 1.0 || vAge >= 1.0) discard;
  float grow = 1.0 - pow(1.0 - vAge, 3.0);
  float fade = (1.0 - vAge) * (1.0 - vAge);
  float width = mix(0.09, 0.03, vAge);
  float front = smoothstep(0.0, 0.1, vAge) * exp(-pow((r - grow * 0.92) / width, 2.0));
  float echo = exp(-pow((r - grow * 0.62) / (width * 0.8), 2.0)) * 0.35;

  float angle = atan(vUv2.y, vUv2.x);
  float rays = pow(abs(sin(angle * 4.0 + 0.6)) * abs(cos(angle * 2.5)), 3.0);
  float spark = 1.0 - smoothstep(0.0, 0.28, vAge);
  float core = spark * (exp(-r * r * 70.0) + rays * exp(-r * 7.0) * 0.9);

  float a = clamp((front * 0.75 + echo) * fade + core, 0.0, 1.0);
  gl_FragColor = vec4(mix(uColor, vec3(1.0), core), a);
}
