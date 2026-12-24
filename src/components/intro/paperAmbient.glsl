#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_pointer;
uniform vec3 u_bg;
uniform vec3 u_accent;
uniform float u_reduced;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(u_resolution, vec2(1.0));
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 st = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = u_reduced > 0.5 ? 0.0 : u_time;
  vec2 focus = vec2(
    (u_pointer.x - 0.5) * aspect * 0.65 + sin(t * 0.25) * 0.08,
    (0.5 - u_pointer.y) * 0.45 + cos(t * 0.19) * 0.05
  );

  float dist = length(st - focus);
  float lamp = exp(-dist * dist * 2.4);

  // Fine organic paper fiber weave
  float fiber = valueNoise(gl_FragCoord.xy * 0.045 + vec2(t * 0.12, -t * 0.08));
  float grain = (hash21(gl_FragCoord.xy) - 0.5) * 0.032;

  float wash = clamp(lamp * 0.22 + (fiber - 0.5) * 0.075, 0.0, 0.34);
  vec3 color = mix(u_bg, u_accent, wash) + vec3(grain);

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 0.72);
}
