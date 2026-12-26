/**
 * One photographic studio, evaluated analytically. The raymarched metal, every chrome mesh and the
 * generated environment map all sample this same function, so objects can hand over to each other
 * without the lighting changing.
 *
 * Directions are world space. `rough` widens every panel edge, which is what blurs reflections.
 */
export const STUDIO_UNIFORMS = /* glsl */ `
uniform vec3 uKey;        /* section light, linear colour */
uniform vec3 uFill;       /* quiet second colour, linear */
uniform vec3 uRoom;       /* colour of the walls, black in the usual dark studio */
uniform float uKeyGain;   /* strength of the coloured panels */
uniform vec2 uLightShift; /* slow drift and pointer parallax */
uniform vec4 uLamp;       /* small light carried by the pointer: direction, and strength */
`;

export const STUDIO_FUNCTION = /* glsl */ `
float studioPanel(vec3 d, vec3 c, vec3 n, vec3 u, vec2 h, float blur) {
  float dn = dot(d, n);
  float t = dot(c, n) / (abs(dn) < 1e-4 ? 1e-4 : dn);
  if (t <= 0.0) return 0.0;
  vec3 p = d * t - c;
  vec3 v = cross(n, u);
  vec2 q = abs(vec2(dot(p, u), dot(p, v)));
  vec2 m = 1.0 - smoothstep(h - blur, h + blur, q);
  /* A strip blurred beyond its own width has to get dimmer, or thin lights would sparkle. */
  vec2 keep = h / (h + 0.62 * max(blur - h, 0.0));
  return m.x * m.y * keep.x * keep.y;
}

/* A panel whose brightness ramps across its width, the way a scrimmed softbox does. */
float studioRamp(float x, float a, float b) { return smoothstep(a, b, x); }

vec3 studio(vec3 d, float rough) {
  d = normalize(d + vec3(uLightShift.x, 0.0, uLightShift.y) * 0.22);
  float b = 0.045 + rough * 3.2;

  /* The room. Bright scrim overhead falling into a dark floor, with a soft horizon. */
  float up = smoothstep(-0.12 - rough, 0.95, d.y);
  vec3 col = mix(vec3(0.0050), vec3(0.150, 0.154, 0.162), up * up);
  col += uRoom * (0.62 + 0.38 * d.y - 0.22 * d.z);

  /* Broad key wrap from the upper left. This is what models curved surfaces. */
  float wrap = max(dot(d, vec3(-0.5145, 0.5880, 0.6242)), 0.0);
  col += wrap * wrap * wrap * vec3(0.300, 0.305, 0.315);

  /* Dark flags either side of the camera give the chrome its contrast. */
  float flagL = smoothstep(0.30, 0.52, d.z) * (1.0 - smoothstep(0.10, 0.34, abs(d.x + 0.52)));
  float flagR = smoothstep(0.30, 0.52, d.z) * (1.0 - smoothstep(0.08, 0.30, abs(d.x - 0.46)));
  col *= 1.0 - 0.80 * max(flagL, flagR) * (1.0 - rough);

  /* Wide overhead softbox. */
  float top = studioPanel(d, vec3(0.0, 3.4, 0.9), vec3(0.0, 1.0, 0.0), vec3(1.0, 0.0, 0.0), vec2(5.4, 1.35), b);
  float topCore = 1.0 - 0.55 * sat(abs(d.x) * 1.15);
  col += top * topCore * mix(0.30, 1.30, studioRamp(d.z, -0.45, 0.72)) * vec3(1.0, 0.985, 0.965) * 1.35;

  /* Tall strip on the left. Carries the long vertical highlight. */
  vec3 nl = normalize(vec3(-1.0, 0.0, 0.28));
  float left = studioPanel(d, vec3(-4.2, 0.7, 1.2), nl, vec3(0.0, 1.0, 0.0), vec2(3.4, 0.66), b);
  col += left * mix(1.2, 0.35, studioRamp(d.z, -0.1, 0.50)) * mix(0.65, 1.1, studioRamp(d.y, -0.5, 0.5)) * vec3(0.96, 0.98, 1.0) * 1.55;

  /* Large tinted panel on the right. This is the light that changes with the section. */
  vec3 nr = normalize(vec3(1.0, 0.0, -0.10));
  float right = studioPanel(d, vec3(4.4, 0.2, -0.3), nr, vec3(0.0, 1.0, 0.0), vec2(2.9, 1.75), b * 1.8);
  col += right * mix(1.15, 0.35, studioRamp(d.y, -0.60, 0.70)) * mix(1.2, 0.5, studioRamp(d.z, -0.45, 0.35)) * uKey * 1.35 * uKeyGain;

  /* Low tinted bounce from the opposite side. */
  float low = studioPanel(d, vec3(-1.4, -2.6, 1.6), vec3(0.0, -1.0, 0.0), vec3(1.0, 0.0, 0.0), vec2(2.8, 0.90), b * 2.4);
  col += low * mix(uFill, uKey, 0.35) * 0.42 * uKeyGain;

  /*
   * Two thin strips behind the subject. At grazing angles they become the rim light. They are far brighter than white,
   * so where one is thinner than a pixel it has to spread further than its size alone would ask for, or the outline
   * breaks into bright dots.
   */
  vec3 nb = vec3(0.0, 0.0, -1.0);
  float br = b + max(b - 0.15, 0.0) * 3.0;
  float rimR = studioPanel(d, vec3(2.9, 0.6, -3.6), nb, vec3(1.0, 0.0, 0.0), vec2(0.22, 3.0), br);
  float rimL = studioPanel(d, vec3(-2.7, 0.8, -3.6), nb, vec3(1.0, 0.0, 0.0), vec2(0.15, 3.0), br);
  col += (rimR * mix(vec3(1.0), uKey, 0.70) + rimL * mix(vec3(1.0), uKey, 0.25)) * 3.0;

  /* The pointer carries a small soft light of its own, so every reflection answers to it. */
  float lamp = max(dot(d, uLamp.xyz), 0.0);
  lamp *= lamp; lamp *= lamp;
  col += lamp * lamp * lamp * uLamp.w * mix(vec3(1.0), uKey, 0.4) / (1.0 + rough * 3.0);

  /* Floor glow from the pool of light the subject stands in. */
  col += smoothstep(-0.30, -1.0, d.y) * (vec3(0.022) + uKey * 0.030 * uKeyGain);
  return col;
}
`;
