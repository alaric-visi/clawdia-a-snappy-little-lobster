// Fine surface detail from one tiling texture, projected along all three axes so
// sculpted shapes need no UVs. Texture channels: rg = slope of the bumps,
// b = colour mottling, a = pattern (freckles on shell, pits on rock).
uniform sampler2D uDetailMap;
uniform float uDetailScale;
varying vec3 vRest;   // position and normal before any animation, so the pattern sticks
varying vec3 vRestN;

struct Detail {
  vec3 slope;
  float mottle;
  float pattern;
};

Detail readDetail() {
  vec3 w = pow(abs(normalize(vRestN)), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 p = vRest * uDetailScale;
  vec4 x = texture2D(uDetailMap, p.zy);
  vec4 y = texture2D(uDetailMap, p.xz);
  vec4 z = texture2D(uDetailMap, p.xy);
  x.rg = x.rg * 2.0 - 1.0;
  y.rg = y.rg * 2.0 - 1.0;
  z.rg = z.rg * 2.0 - 1.0;
  Detail d;
  d.slope = w.x * vec3(0.0, x.g, x.r) + w.y * vec3(y.r, 0.0, y.g) + w.z * vec3(z.r, z.g, 0.0);
  d.mottle = dot(w, vec3(x.b, y.b, z.b));
  d.pattern = dot(w, vec3(x.a, y.a, z.a));
  return d;
}

// Tilts a view-space normal by the bumps' slope (Mikkelsen's surface-gradient method).
vec3 bumpNormal(vec3 n, vec3 viewPos, vec3 slope, float amount) {
  vec3 px = dFdx(viewPos);
  vec3 py = dFdy(viewPos);
  vec3 r1 = cross(py, n);
  vec3 r2 = cross(n, px);
  float det = dot(px, r1);
  vec3 g = sign(det) * (dot(slope, dFdx(vRest)) * r1 + dot(slope, dFdy(vRest)) * r2);
  return normalize(abs(det) * n - amount * g);
}
