import {
  AdditiveBlending,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Texture,
} from 'three';

/** Colours in these shaders are CSS colours, like on the page and in the backdrop. */
export const PAPER = /* glsl */ `
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
const vec3 STOCK = vec3(0.953, 0.918, 0.847);
/* Matt paper under one light from the upper left. What turns away from it takes on the blue of the room. */
vec3 paperLight(vec3 color, vec3 n) {
  float key = clamp(dot(n, vec3(-0.427, 0.601, 0.675)) / 0.675, 0.0, 1.45);
  return color * mix(vec3(0.27, 0.35, 0.62), vec3(1.0, 0.995, 0.985), pow(key, 0.72));
}
`;

const BENT = /* glsl */ `
float bow(float t, float angle, float size) { return abs(angle) < 0.002 ? 0.0 : (1.0 - cos(angle * t)) / angle * size; }
float run(float t, float angle, float size) { return abs(angle) < 0.002 ? t * size : sin(angle * t) / angle * size; }
/* A sheet of paper, bent around both axes and with one loose corner. */
vec3 bent(vec2 q, vec2 size, vec2 bend, float corner) {
  float c = clamp((q.x - q.y - 0.52) / 0.48, 0.0, 1.0);
  c *= c;
  return vec3(run(q.x, bend.x, size.x) - c * corner * 0.10 * size.x,
              run(q.y, bend.y, size.y) + c * corner * 0.10 * size.x,
              bow(q.x, bend.x, size.x) + bow(q.y, bend.y, size.y) + c * corner * 0.34 * size.x);
}
`;

const HERO_VERTEX = /* glsl */ `
uniform vec2 uSize;
uniform vec2 uBend;
uniform float uCorner;
uniform vec3 uRoll;   /* height in the world, reach and lift of the roller it is pulled over */
varying vec2 vQ;
varying vec3 vN;
${BENT}
vec3 place(vec2 q) {
  vec3 w = (modelMatrix * vec4(bent(q, uSize, uBend, uCorner), 1.0)).xyz;
  float d = (w.y - uRoll.x) / uRoll.y;
  w.z += uRoll.z * exp(-d * d);
  return w;
}
void main() {
  vQ = position.xy;
  vec3 w = place(position.xy);
  vN = normalize(cross(place(position.xy + vec2(0.012, 0.0)) - w, place(position.xy + vec2(0.0, 0.012)) - w));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;
const HERO_FRAGMENT = /* glsl */ `
uniform sampler2D uCover;
uniform sampler2D uBefore;
uniform sampler2D uNow;
uniform vec2 uSize;
uniform float uReveal;  /* how much of the metal has become paper, from the top */
uniform float uScan;    /* how far the light has come on the glass */
uniform float uLamp;    /* strength of the light, at whichever of the two is moving */
varying vec2 vQ;
varying vec3 vN;
${PAPER}
void main() {
  float down = 0.5 - vQ.y;
  if (down > uReveal) discard;
  vec3 color;
  if (gl_FrontFacing) color = texture2D(uCover, vQ + 0.5).rgb;
  else {
    vec2 uv = vec2(0.5 - vQ.x, vQ.y + 0.5);
    color = down < uScan ? texture2D(uNow, uv, -0.6).rgb : texture2D(uBefore, uv, -0.6).rgb;
  }
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  float at = uReveal < 1.0 ? uReveal : uScan;
  float d = (down - at) * uSize.y / uSize.x;
  color = paperLight(color * (0.985 + 0.03 * hash21(floor(vQ * uSize * 260.0))), n);
  color += vec3(1.0, 0.95, 0.82) * uLamp * (0.55 * exp(-d * d * 900.0) + 0.16 * exp(-abs(d) * 9.0));
  gl_FragColor = vec4(color, 1.0);
}
`;

/** The visitor's own sheet: printed by the light in the opening, turned over, and laid on the glass of the desk. */
export function createHero(cover: Texture) {
  const mesh = new Mesh(
    new PlaneGeometry(1, 1, 28, 40),
    new ShaderMaterial({
      name: 'xerox-sheet',
      vertexShader: HERO_VERTEX,
      fragmentShader: HERO_FRAGMENT,
      side: DoubleSide,
      uniforms: {
        uCover: { value: cover },
        uBefore: { value: null as Texture | null },
        uNow: { value: null as Texture | null },
        uSize: { value: new Vector2(1, 1.4) },
        uBend: { value: new Vector2() },
        uCorner: { value: 0 },
        uRoll: { value: new Vector3(0, 1, 0) },
        uReveal: { value: 0 },
        uScan: { value: 1 },
        uLamp: { value: 0 },
      },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** The light itself: a bright line and what it does to the air around it. */
export function createLamp() {
  const mesh = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      name: 'xerox-lamp',
      vertexShader:
        'varying vec2 vQ; void main() { vQ = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
varying vec2 vQ;
uniform float uAmount;
uniform float uThin;
void main() {
  float ends = 1.0 - smoothstep(0.80, 0.86, abs(vQ.x));
  float y = abs(vQ.y);
  float core = (1.0 - smoothstep(uThin * 0.7, uThin, y)) * ends;
  float glow = exp(-y * 7.0) * (1.0 - y) * (1.0 - smoothstep(0.55, 1.0, abs(vQ.x)));
  vec3 color = vec3(1.0, 0.98, 0.93) * core + vec3(1.0, 0.92, 0.74) * glow * 0.55;
  gl_FragColor = vec4(color * uAmount, 1.0);
}`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uAmount: { value: 0 }, uThin: { value: 0.05 } },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 14;
  return mesh;
}

const LOOSE_VERTEX = /* glsl */ `
attribute vec4 aPlace;  /* centre in the world and height of the sheet */
attribute vec4 aTurn;   /* three angles and the bend across */
attribute vec4 aLook;   /* share of air in front of it, what is printed, bend along, loose corner */
varying vec2 vQ;
varying vec3 vN;
varying vec2 vLook;
${BENT}
mat3 turned(vec3 a) {
  vec3 c = cos(a), s = sin(a);
  return mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0)
       * mat3(c.y, 0.0, -s.y, 0.0, 1.0, 0.0, s.y, 0.0, c.y)
       * mat3(1.0, 0.0, 0.0, 0.0, c.x, s.x, 0.0, -s.x, c.x);
}
void main() {
  vQ = position.xy;
  vLook = aLook.xy;
  vec2 size = vec2(0.707, 1.0) * aPlace.w;
  vec2 bend = vec2(aTurn.w, aLook.z);
  mat3 m = turned(aTurn.xyz);
  vec3 p = bent(vQ, size, bend, aLook.w);
  vN = m * normalize(cross(bent(vQ + vec2(0.02, 0.0), size, bend, aLook.w) - p, bent(vQ + vec2(0.0, 0.02), size, bend, aLook.w) - p));
  gl_Position = aPlace.w <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(aPlace.xyz + m * p, 1.0);
}
`;
const LOOSE_FRAGMENT = /* glsl */ `
uniform sampler2D uArt;
uniform vec3 uAir;
varying vec2 vQ;
varying vec3 vN;
varying vec2 vLook;
${PAPER}
/* Lines of text, seen from too far away to be read. */
float written(vec2 q) {
  vec2 t = vec2((q.x + 0.38) / 0.76, (0.40 - q.y) / 0.80);
  float row = floor(t.y * 19.0);
  float head = step(row, 1.0);
  float end = head > 0.5 ? 0.62 : (mod(row, 5.0) < 0.5 ? 0.0 : 0.72 + 0.28 * hash21(vec2(row, 2.0)));
  float line = 1.0 - smoothstep(0.16, 0.22 + fwidth(t.y * 19.0), abs(fract(t.y * 19.0) - 0.5));
  return line * step(0.0, t.x) * step(t.x, end) * step(0.0, t.y) * step(t.y, 1.0);
}
void main() {
  float air = vLook.x, kind = vLook.y;
  vec3 color = STOCK;
  if (gl_FrontFacing) {
    if (kind < 0.5) color = texture2D(uArt, vQ + 0.5).rgb;
    else color = mix(STOCK, vec3(0.114, 0.247, 0.820), written(vQ) * 0.82);
  }
  vec3 lit = paperLight(color, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0));
  /* Far away only the light and the shade of a sheet are left, in the colour of the air. */
  float grey = dot(lit, vec3(0.3, 0.5, 0.2));
  gl_FragColor = vec4(mix(lit, uAir * (0.80 + 0.36 * grey), air), 1.0);
}
`;

/** Loose sheets at different distances. One draw call for all of them. */
export function createLoose(count: number) {
  const plane = new PlaneGeometry(1, 1, 12, 16);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.instanceCount = count;
  const make = (): InstancedBufferAttribute =>
    new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  const [place, turn, look] = [make(), make(), make()];
  geometry.setAttribute('aPlace', place);
  geometry.setAttribute('aTurn', turn);
  geometry.setAttribute('aLook', look);
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'loose-sheets',
      vertexShader: LOOSE_VERTEX,
      fragmentShader: LOOSE_FRAGMENT,
      side: DoubleSide,
      uniforms: { uArt: { value: null as Texture | null }, uAir: { value: new Vector3() } },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, place, turn, look };
}

const SEAM_FRAGMENT = /* glsl */ `
varying vec2 vQ;     /* across the window in units of the radius, and -1 to 1 over the roller */
varying vec4 vKind;
uniform float uTurn;
uniform float uLight; /* where the light hits, in the same units */
uniform vec3 uAir;
void main() {
  /* A shaft carries on where the roller ends. */
  float past = max(vKind.z - vQ.x, vQ.x - vKind.w);
  float body = smoothstep(0.03, -0.03, past);
  float r = mix(0.34, 1.0, step(past, 0.0));
  float y = vQ.y / r;
  if (abs(y) > 1.0) discard;
  float z = sqrt(1.0 - y * y);
  /* Reflection straight up or down the room, for somebody who stands in front of it. */
  float up = 2.0 * z * y;
  float hot = exp(-pow((vQ.x - uLight) / 11.0, 2.0));
  vec3 color = mix(vec3(0.055, 0.080, 0.24), vec3(0.50, 0.58, 0.86), smoothstep(-0.35, 1.0, up));
  color = mix(color, uAir * 1.15, 0.30 * smoothstep(0.1, -0.9, up));
  color += vec3(1.0, 0.98, 0.95) * (0.42 + 0.50 * hot) * smoothstep(0.17, 0.02, abs(y - 0.52));
  color += vec3(0.80, 0.86, 1.0) * 0.30 * smoothstep(0.10, 0.0, abs(y - 0.86));
  color += vec3(0.95, 0.90, 0.80) * 0.16 * smoothstep(0.24, 0.0, abs(y + 0.62));
  color *= 0.55 + 0.45 * smoothstep(0.0, 0.42, z);

  float round = asin(clamp(y, -1.0, 1.0)) + uTurn / vKind.x;
  if (vKind.y > 0.5) {
    /* An engraved roller carries the ink in little cells, the same screen that prints the dots. */
    vec2 c = vec2(vQ.x * 4.6, round * 4.6);
    c.x += 0.5 * mod(floor(c.y), 2.0);
    float cell = length(fract(c) - 0.5);
    float w = fwidth(vQ.x) * 4.6;
    float ink = 1.0 - smoothstep(0.30 - w, 0.30 + w, cell);
    color = mix(color, vec3(0.055, 0.12, 0.50) + color * 0.22, ink * 0.85 * z);
  } else {
    /* Fine grooves near both ends show that it turns. */
    float band = smoothstep(2.6, 2.4, abs(past + 3.2)) * body;
    float groove = smoothstep(0.35, 0.0, abs(fract(round * 6.366) - 0.5) - 0.12);
    color *= 1.0 - 0.34 * groove * band * z;
  }
  color *= mix(0.62, 1.0, step(past, 0.0));
  color *= 1.0 - 0.5 * smoothstep(0.10, 0.0, past) * step(0.0, past);
  gl_FragColor = vec4(color, 1.0);
}
`;

/** Rollers that lie across the whole window between two parts of the page. Drawn flat, because that is how they are seen. */
export function createSeams(count: number) {
  const plane = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.instanceCount = count;
  const make = (): InstancedBufferAttribute =>
    new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  const [box, kind] = [make(), make()];
  geometry.setAttribute('aBox', box);
  geometry.setAttribute('aKind', kind);
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'seam-rollers',
      vertexShader: /* glsl */ `
attribute vec4 aBox;   /* height in the world, depth, radius, half the window */
attribute vec4 aKind;  /* radius for turning, engraved or plain, left and right end in radii */
varying vec2 vQ;
varying vec4 vKind;
void main() {
  vKind = aKind;
  vQ = vec2(position.x * aBox.w / max(aBox.z, 1e-4), position.y);
  gl_Position = aBox.z <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0)
    : projectionMatrix * viewMatrix * vec4(position.x * aBox.w, aBox.x + position.y * aBox.z, aBox.y, 1.0);
}`,
      fragmentShader: SEAM_FRAGMENT,
      uniforms: { uTurn: { value: 0 }, uLight: { value: 0 }, uAir: { value: new Vector3() } },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh, box, kind };
}
