import {
  BoxGeometry,
  DoubleSide,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
  type Texture,
} from 'three';
import { SHEET_GLSL } from '@/features/education/bend';

/** Sheets that throw a shadow at the same time. */
export const SHADES = 4;

/**
 * Light on paper and cloth. Colours are CSS colours like on the page, so a printed letter has the contrast it was
 * designed with as soon as the sheet faces the reader.
 */
export const LAMP = /* glsl */ `
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
const vec3 KEY = vec3(-0.40, 0.50, 0.77);
/* The lamp stands on the upper left. What turns away from it falls back to the green of the room. */
vec3 lit(vec3 color, vec3 n) {
  float key = clamp(dot(n, KEY) / 0.77, 0.0, 1.32);
  return color * mix(vec3(0.24, 0.27, 0.25), vec3(1.0, 0.995, 0.97), pow(key, 0.8));
}
`;

/** Every point of a resting page: down into the fold, a gentle arch, then flat on top of the pages below. */
const RISE = /* glsl */ `
float rise(float x) { return 1.0 - exp(-x * 13.0); }
float arch(float x) { float d = (x - 0.15) / 0.09; return 0.011 * exp(-d * d); }
`;

const LEAF_VERTEX = /* glsl */ `
uniform vec4 uBend;
uniform float uWidth;
uniform vec4 uLevel;  /* height of the pages on the right and on the left, share turned, air below */
varying vec2 vPage;
varying vec2 vAt;
varying vec3 vNormalW;
${SHEET_GLSL}
${RISE}
float offset(float x) {
  float way = 1.0 - 2.0 * uLevel.z;
  return mix(uLevel.x, -uLevel.y, uLevel.z) * rise(x) + way * (arch(x) + uLevel.w);
}
void main() {
  vec2 q = vec2(uv.x * uWidth, uv.y - 0.5);
  vec3 front, beside;
  vec3 p = placeOnSheet(uBend, uWidth, q, front);
  vec3 t = normalize(placeOnSheet(uBend, uWidth, q + vec2(0.008, 0.0), beside) - p);
  float h = offset(q.x);
  vec3 n = normalize(front - t * (offset(q.x + 0.008) - h) / 0.008);
  p += front * h;
  vPage = uv;
  vAt = p.xy;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
const LEAF_FRAGMENT = /* glsl */ `
uniform sampler2D uFront;
uniform sampler2D uBack;
uniform vec2 uInk;             /* how much of each side is printed */
uniform float uEnd;            /* 1 for the coloured end paper */
uniform float uUnder;          /* 1 while it lies still and others pass above */
uniform vec4 uShade[${SHADES}];  /* outer edge of a sheet in the air: x and height, at the foot and at the head */
uniform float uShadeOn[${SHADES}];
varying vec2 vPage;
varying vec2 vAt;
varying vec3 vNormalW;
${LAMP}
void main() {
  bool front = gl_FrontFacing;
  vec2 uv = vec2(front ? vPage.x : 1.0 - vPage.x, vPage.y);
  vec3 print = front ? mix(vec3(1.0), texture2D(uFront, uv).rgb, uInk.x) : mix(vec3(1.0), texture2D(uBack, uv).rgb, uInk.y);
  vec3 other = front ? mix(vec3(1.0), texture2D(uBack, vec2(1.0 - uv.x, uv.y)).rgb, uInk.y) : mix(vec3(1.0), texture2D(uFront, vec2(1.0 - uv.x, uv.y)).rgb, uInk.x);
  float fibre = hash21(floor(vPage * vec2(420.0, 560.0))) * 0.6 + hash21(floor(vPage * 130.0)) * 0.4;
  vec3 paper = vec3(0.968, 0.942, 0.886) * (0.985 + 0.022 * fibre);
  /* End paper: deep green with a small repeating leaf. */
  if (uEnd > 0.5 && front) {
    vec2 k = vPage * vec2(13.0, 18.0);
    k.x += 0.5 * mod(floor(k.y), 2.0);
    vec2 c = fract(k) - 0.5;
    float leaf = smoothstep(0.02, -0.02, max(length(c - vec2(0.12, 0.0)), length(c + vec2(0.12, 0.0))) - 0.27);
    paper = mix(vec3(0.075, 0.235, 0.175), vec3(0.17, 0.40, 0.30), leaf * 0.7) * (0.96 + 0.06 * fibre);
  }
  vec3 color = paper * print;
  vec3 n = normalize(vNormalW) * (front ? 1.0 : -1.0);
  vec3 light = lit(color, n);
  /* Held against the lamp, paper lets some light through, and the print of the other side with it. */
  float through = clamp(dot(-n, KEY), 0.0, 1.0);
  light += vec3(0.40, 0.33, 0.22) * paper * print * mix(vec3(1.0), other, 0.55) * through;
  /* It is dark where the pages meet. */
  light *= 1.0 - 0.52 * exp(-vPage.x * 15.0) - 0.10 * exp(-vPage.x * 4.0);
  if (uUnder > 0.5) {
    for (int i = 0; i < ${SHADES}; i++) {
      if (uShadeOn[i] < 0.01) continue;
      vec4 e = uShade[i];
      float t = clamp(vAt.y + 0.5, 0.0, 1.0);
      float high = max(mix(e.y, e.w, t), 0.0);
      float edge = mix(e.x, e.z, t) + 0.30 * high;
      float soft = 0.012 + 0.34 * high;
      float inside = vAt.x > 0.0 ? 1.0 - smoothstep(edge - soft, edge + soft, vAt.x) : smoothstep(edge - soft, edge + soft, vAt.x);
      light *= 1.0 - uShadeOn[i] * inside * 0.58 / (1.0 + 1.5 * high);
    }
  }
  gl_FragColor = vec4(light, 1.0);
}
`;

const BLOCK_VERTEX = /* glsl */ `
uniform float uWidth;
uniform vec2 uFill;   /* height of the lower board and of the top page */
uniform float uSide;  /* 1 on the right, -1 on the left */
varying vec3 vBlock;
varying vec3 vNormalW;
varying float vFace;
${RISE}
void main() {
  float x = position.x * (uWidth - 0.006);
  float top = uFill.y * rise(x) + arch(x) - 0.004;
  float z = mix(uFill.x, max(top, uFill.x), position.z);
  /* The cut edge leans, because the upper sheets start further round the spine. */
  float lean = 0.20 * (z - uFill.x) * position.x;
  vBlock = vec3(x, position.y, (z - uFill.x));
  vFace = abs(normal.x);
  vec3 p = vec3(uSide * (x - lean), position.y * 0.988, z);
  vNormalW = normalize(mat3(modelMatrix) * (normal * vec3(uSide, 1.0, 1.0)));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
const BLOCK_FRAGMENT = /* glsl */ `
varying vec3 vBlock;
varying vec3 vNormalW;
varying float vFace;
${LAMP}
void main() {
  float at = vBlock.z * 620.0;
  float line = floor(at);
  float fade = smoothstep(1.2, 0.3, fwidth(at));
  float along = vFace > 0.5 ? vBlock.y : vBlock.x;
  float tone = 0.80 + 0.20 * mix(0.5, hash21(vec2(line, 1.0)), fade) - 0.07 * hash21(vec2(line, floor(along * 24.0))) * fade;
  gl_FragColor = vec4(lit(vec3(0.90, 0.85, 0.745) * tone, normalize(vNormalW)), 1.0);
}
`;

export type LeafMesh = Mesh<PlaneGeometry, ShaderMaterial>;

export function createPaper() {
  const plane = new PlaneGeometry(1, 1, 40, 14);
  const shades = {
    uShade: { value: Array.from({ length: SHADES }, () => new Vector4()) },
    uShadeOn: { value: new Array<number>(SHADES).fill(0) },
  };
  const width = { value: 0.74 };
  const leaf = (): LeafMesh => {
    const mesh = new Mesh(
      plane,
      new ShaderMaterial({
        name: 'book-leaf',
        vertexShader: LEAF_VERTEX,
        fragmentShader: LEAF_FRAGMENT,
        side: DoubleSide,
        toneMapped: false,
        uniforms: {
          ...shades,
          uWidth: width,
          uBend: { value: new Vector4() },
          uLevel: { value: new Vector4() },
          uFront: { value: null as Texture | null },
          uBack: { value: null as Texture | null },
          uInk: { value: new Vector2() },
          uEnd: { value: 0 },
          uUnder: { value: 0 },
        },
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  };
  const cube = new BoxGeometry(1, 1, 1, 22, 1, 1).translate(0.5, 0, 0.5);
  const block = (side: number): Mesh<BoxGeometry, ShaderMaterial> => {
    const mesh = new Mesh(
      cube,
      new ShaderMaterial({
        name: 'book-block',
        vertexShader: BLOCK_VERTEX,
        fragmentShader: BLOCK_FRAGMENT,
        side: DoubleSide,
        toneMapped: false,
        uniforms: { uWidth: width, uFill: { value: new Vector2() }, uSide: { value: side } },
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  };
  return { leaf, right: block(1), left: block(-1), shades, width, geometries: [plane, cube] };
}
