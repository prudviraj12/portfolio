import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  NearestFilter,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Texture,
} from 'three';
import { DRUM, MOST_SHEETS, NIP, SHEET, type Track } from '@/features/projects/digital-xerox/run';
import { PAPER } from './sheets';

/** Seen from above at this angle. Depth runs to the lower left, like in a drawing of a machine. */
const PITCH = 0.64;
const SLANT = -0.34;

const WAY = /* glsl */ `
uniform sampler2D uTrack;
uniform vec2 uWay;      /* number of points and the distance between them */
vec4 along(float s) {
  float last = uWay.x - 1.0;
  float x = clamp(s / uWay.y, 0.0, last - 0.001);
  int i = int(x);
  vec4 m = mix(texelFetch(uTrack, ivec2(i, 0), 0), texelFetch(uTrack, ivec2(i + 1, 0), 0), x - float(i));
  m.zw = normalize(m.zw);
  m.xy += m.zw * (s - clamp(s, 0.0, last * uWay.y));
  return m;
}
/* The view is a slanted one, so turning a normal is not the same as moving a point. */
uniform vec2 uPitch;
vec3 facing(vec3 n) { return normalize(vec3(n.x, n.y * uPitch.x - n.z * uPitch.y, n.y * uPitch.y + n.z * uPitch.x)); }
`;

const SHEET_VERTEX = /* glsl */ `
attribute vec4 aSheet;  /* distance along the way, lift, curl of the ends, whether it is there */
uniform vec2 uPaper;
varying vec2 vQ;
varying vec3 vN;
varying float vS;
${WAY}
void main() {
  vQ = position.xy;
  vS = aSheet.x + vQ.x * uPaper.x;
  vec4 t = along(vS);
  vec2 n = vec2(-t.w, t.z);
  float e = abs(vQ.x) * 2.0;
  float curl = aSheet.z * e * e * e;
  vec3 p = vec3(t.xy + n * (aSheet.y + curl), -vQ.y * uPaper.y);
  float slope = aSheet.z * 6.0 * e * e * sign(vQ.x) / uPaper.x;
  vN = facing(vec3(n - t.zw * slope, 0.0));
  gl_Position = aSheet.w <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
const SHEET_FRAGMENT = /* glsl */ `
uniform sampler2D uArt;
uniform float uLamp;    /* where the light stands on the way */
uniform float uPower;
uniform float uBlank;   /* 1 when the light has to print the sheet first */
uniform float uDim;
varying vec2 vQ;
varying vec3 vN;
varying float vS;
${PAPER}
void main() {
  vec3 color = STOCK;
  float past = vS - uLamp;
  if (gl_FrontFacing) {
    vec3 art = texture2D(uArt, vQ + 0.5, -0.4).rgb;
    color = mix(art, STOCK, uBlank * smoothstep(0.012, -0.012, past));
  }
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  color = paperLight(color, n) * uDim;
  color += vec3(1.0, 0.95, 0.80) * uPower * (0.62 * exp(-past * past * 420.0) + 0.20 * exp(-abs(past) * 5.0));
  gl_FragColor = vec4(color, 1.0);
}
`;

/** Sheets that follow a way through space and bend with it. */
export function createStream(count: number) {
  const plane = new PlaneGeometry(1, 1, 30, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.instanceCount = count;
  const sheets = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  geometry.setAttribute('aSheet', sheets);
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      name: 'stream-of-paper',
      vertexShader: SHEET_VERTEX,
      fragmentShader: SHEET_FRAGMENT,
      side: DoubleSide,
      uniforms: {
        uTrack: { value: null as Texture | null },
        uWay: { value: new Vector2(2, 1) },
        uPitch: { value: new Vector2(1, 0) },
        uPaper: { value: new Vector2(SHEET.length, SHEET.width) },
        uArt: { value: null as Texture | null },
        uLamp: { value: 0 },
        uPower: { value: 0 },
        uBlank: { value: 1 },
        uDim: { value: 1 },
      },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, sheets };
}

export function trackTexture({ points, count }: Pick<Track, 'points' | 'count'>): DataTexture {
  const texture = new DataTexture(points, count, 1, RGBAFormat, FloatType);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

const BOX_VERTEX = /* glsl */ `
attribute vec4 aBox;    /* place along the way or across, height, length, thickness */
attribute vec3 aKind;   /* 1 stands straight, width, brightness */
varying vec3 vN;
varying vec2 vUv;
varying float vTone;
${WAY}
void main() {
  vUv = uv;
  vTone = aKind.z;
  vec3 p, n;
  if (aKind.x > 0.5) {
    p = vec3(aBox.x + position.x * aBox.z, aBox.y + position.y * aBox.w, position.z * aKind.y);
    n = normal;
  } else {
    vec4 t = along(aBox.x + position.x * aBox.z);
    vec2 up = vec2(-t.w, t.z);
    p = vec3(t.xy + up * (aBox.y + position.y * aBox.w), position.z * aKind.y);
    n = vec3(t.zw * normal.x + up * normal.y, normal.z);
  }
  vN = facing(n);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
const ENAMEL = /* glsl */ `
/* Cobalt enamel with a bright bevel, as if the drawing had become solid. */
vec3 enamel(vec3 n, float tone, float edge) {
  float key = clamp(dot(n, vec3(-0.427, 0.601, 0.675)), 0.0, 1.0);
  vec3 color = mix(vec3(0.030, 0.062, 0.27), vec3(0.150, 0.27, 0.80), key * key) * tone;
  return mix(color, vec3(0.62, 0.72, 1.0), edge * 0.55);
}
`;
const BOX_FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec2 vUv;
varying float vTone;
${ENAMEL}
void main() {
  vec2 d = min(vUv, 1.0 - vUv) / max(fwidth(vUv), 1e-5);
  float edge = 1.0 - smoothstep(0.6, 1.8, min(d.x, d.y));
  gl_FragColor = vec4(enamel(normalize(vN), vTone, edge), 1.0);
}
`;

const ROLL_VERTEX = /* glsl */ `
attribute vec4 aRoll;   /* axis, radius, kind */
attribute vec2 aSpin;   /* length and direction */
uniform vec2 uPitch;
uniform float uPulled;
varying vec3 vN;
varying vec3 vP;
varying float vKind;
varying float vSpin;
void main() {
  vN = normal;
  vP = position;
  vKind = aRoll.w;
  vSpin = aSpin.y * uPulled / aRoll.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(aRoll.xy + position.xy * aRoll.z, position.z * aSpin.x, 1.0);
}
`;
const ROLL_FRAGMENT = /* glsl */ `
uniform vec2 uPitch;
uniform float uPower;
varying vec3 vN;
varying vec3 vP;
varying float vKind;
varying float vSpin;
void main() {
  vec3 n = normalize(vN);
  vec3 v = vec3(0.0, uPitch.y, uPitch.x);
  float angle = atan(vP.y, vP.x) - vSpin;
  vec3 color;
  if (abs(n.z) > 0.5) {
    float r = length(vP.xy);
    /* Turned steel shines in a cross, the bolts show how far it has come round. */
    float shine = pow(abs(cos(atan(vP.y, vP.x) - 0.9)), 6.0);
    color = mix(vec3(0.16, 0.20, 0.40), vec3(0.74, 0.79, 0.95), 0.25 + 0.6 * shine);
    float w = fwidth(r);
    color *= 1.0 - 0.55 * (1.0 - smoothstep(0.0, w * 1.5, abs(r - 0.74)));
    color = mix(color, vec3(0.05, 0.07, 0.20), 1.0 - smoothstep(0.24, 0.24 + w, r));
    vec2 b = vec2(cos(angle), sin(angle)) * r;
    float a = floor(angle / 2.0944 + 0.5) * 2.0944;
    color = mix(color, vec3(0.05, 0.07, 0.20), 1.0 - smoothstep(0.09, 0.09 + w, length(b - 0.50 * vec2(cos(a), sin(a)))));
    if (vKind > 1.5) color = mix(color, vec3(0.05, 0.06, 0.12), step(0.80, r));
  } else {
    vec3 r = reflect(-v, n);
    float up = r.y;
    vec3 steel = mix(vec3(0.05, 0.075, 0.25), vec3(0.52, 0.60, 0.88), smoothstep(-0.5, 0.9, up));
    steel += vec3(1.0, 0.98, 0.95) * 0.85 * smoothstep(0.24, 0.04, abs(r.x + 0.30)) * smoothstep(0.0, 0.5, up);
    steel += vec3(0.60, 0.70, 1.0) * 0.40 * smoothstep(0.12, 0.0, abs(r.x - 0.72));
    float shade = 0.34 + 0.66 * clamp(dot(n, vec3(-0.43, 0.88, 0.20)), 0.0, 1.0);
    if (vKind < 0.5) {
      color = steel * shade;
      float knurl = smoothstep(0.42, 0.40, abs(abs(vP.z) - 0.36)) * step(0.30, abs(vP.z));
      color *= 1.0 - 0.35 * knurl * step(0.5, fract(angle * 5.0929));
    } else if (vKind < 1.5) {
      /* The drum: a deep blue coat under a clear one. */
      color = vec3(0.075, 0.16, 0.62) * (0.35 + 0.9 * shade) + (steel * 0.34) * shade;
      float seam = 1.0 - smoothstep(0.02, 0.035, abs(sin(angle * 0.5)));
      color *= 1.0 - 0.4 * seam;
      color += vec3(1.0, 0.92, 0.74) * uPower * 0.45 * exp(-pow((atan(vP.x, vP.y)) / 0.32, 2.0));
    } else {
      /* Rubber takes hold of the paper. */
      color = vec3(0.062, 0.068, 0.125) * (0.7 + 1.1 * shade) + vec3(0.30, 0.34, 0.50) * 0.35 * smoothstep(0.55, 0.0, abs(r.x + 0.30)) * smoothstep(0.0, 0.6, up);
      color *= 1.0 - 0.30 * step(0.78, fract(angle * 2.5465));
    }
  }
  gl_FragColor = vec4(color, 1.0);
}
`;

const PLATE_FRAGMENT = /* glsl */ `
uniform vec4 uRolls[ROLLS];
varying vec2 vP;
varying vec3 vN;
${ENAMEL}
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  float w = fwidth(vP.y);
  vec2 c = uRolls[0].xy;
  float d = min(box(vP - c - vec2(0.0, -0.22), vec2(1.16, 0.44), 0.16), length(vP - c) - 0.76);
  if (d > 0.0) discard;
  float line = 1.0 - smoothstep(w * 0.6, w * 1.8, abs(d + 0.05));
  float rim = 1.0 - smoothstep(0.0, w * 2.2, -d);
  for (int i = 0; i < ROLLS; i++) {
    float r = length(vP - uRolls[i].xy) - uRolls[i].z;
    line = max(line, 1.0 - smoothstep(w * 0.6, w * 1.6, abs(r - 0.05)));
  }
  vec2 s = abs(vP - c - vec2(0.0, -0.22)) - vec2(1.04, 0.32);
  float bolt = length(s) - 0.028;
  line = max(line, 1.0 - smoothstep(0.0, w * 1.4, abs(bolt)));
  vec3 color = enamel(normalize(vN), 0.86 + 0.10 * vP.y, max(rim, line * 0.55));
  gl_FragColor = vec4(color, 1.0);
}
`;

interface Roller {
  x: number;
  y: number;
  radius: number;
  /** 0 steel, 1 the drum, 2 rubber. */
  kind: number;
  /** Paper runs over it (1) or under it (-1). */
  turns: number;
}
/** The drum first, then two pairs that hold the paper, then the roller that lets it down to the counter. */
function rollersOf(drum: number, step: number): Roller[] {
  const r = 0.15;
  return [
    { x: drum, y: DRUM.y, radius: DRUM.radius - 0.012, kind: 1, turns: -1 },
    { x: drum - NIP, y: r + 0.012, radius: r, kind: 2, turns: 1 },
    { x: drum - NIP, y: -r - 0.004, radius: r, kind: 0, turns: -1 },
    { x: drum + NIP, y: r + 0.012, radius: r, kind: 2, turns: 1 },
    { x: drum + NIP, y: -r - 0.004, radius: r, kind: 0, turns: -1 },
    { x: step - 0.34, y: -0.315, radius: 0.1, kind: 0, turns: -1 },
  ];
}

function instanced(source: BufferGeometry, count: number, attributes: Record<string, number>) {
  const geometry = new InstancedBufferGeometry();
  geometry.index = source.index;
  for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, source.getAttribute(name));
  geometry.instanceCount = count;
  const made = Object.fromEntries(
    Object.entries(attributes).map(([name, size]) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(count * size), size);
      geometry.setAttribute(name, attribute);
      return [name, attribute];
    }),
  );
  return { geometry, made };
}

const BOXES = 5;
const ROLLS = 6;

/** The press: trays, rollers, a drum under a light, and the sheets that go through. */
export function createPress() {
  const group = new Group();
  group.matrixAutoUpdate = false;
  const pitch = { value: new Vector2(Math.cos(PITCH), Math.sin(PITCH)) };
  const way = {
    uTrack: { value: null as Texture | null },
    uWay: { value: new Vector2(2, 1) },
    uPitch: pitch,
  };
  const power = { value: 0 };
  const pulled = { value: 0 };

  const boxes = instanced(new BoxGeometry(1, 1, 1, 14, 1, 1), BOXES, { aBox: 4, aKind: 3 });
  const boards = new Mesh(
    boxes.geometry,
    new ShaderMaterial({
      name: 'press-boards',
      vertexShader: BOX_VERTEX,
      fragmentShader: BOX_FRAGMENT,
      uniforms: { ...way },
    }),
  );
  const cylinder = new CylinderGeometry(1, 1, 1, 48, 1).rotateX(Math.PI / 2);
  const rolls = instanced(cylinder, ROLLS, { aRoll: 4, aSpin: 2 });
  const rollers = new Mesh(
    rolls.geometry,
    new ShaderMaterial({
      name: 'press-rollers',
      vertexShader: ROLL_VERTEX,
      fragmentShader: ROLL_FRAGMENT,
      uniforms: { uPitch: pitch, uPulled: pulled, uPower: power },
    }),
  );
  const plate = new Mesh(
    new PlaneGeometry(2.6, 1.9),
    new ShaderMaterial({
      name: 'press-plate',
      vertexShader: /* glsl */ `
uniform vec2 uPitch;
uniform vec2 uCentre;
varying vec2 vP;
varying vec3 vN;
void main() {
  vP = position.xy + uCentre;
  vN = vec3(0.0, -uPitch.y, uPitch.x);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: PLATE_FRAGMENT,
      defines: { ROLLS },
      uniforms: {
        uPitch: pitch,
        uCentre: { value: new Vector2() },
        uRolls: { value: Array.from({ length: ROLLS * 4 }, () => 0) },
      },
    }),
  );
  const stream = createStream(MOST_SHEETS);
  Object.assign(stream.mesh.material.uniforms, way, { uPower: power });
  stream.mesh.material.uniforms.uDim!.value = 0.88;

  const glow = new Mesh(
    new PlaneGeometry(1.7, 2.1).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      name: 'press-glow',
      vertexShader:
        'varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
varying vec2 vQ;
uniform float uPower;
void main() {
  float x = abs(vQ.x), y = 1.0 - smoothstep(0.72, 1.0, abs(vQ.y));
  float glow = exp(-x * 5.0) * (1.0 - x) * y;
  gl_FragColor = vec4(vec3(1.0, 0.92, 0.74) * glow * 0.42 * uPower, 1.0);
}`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uPower: power },
    }),
  );
  glow.renderOrder = 13;

  const solid = [plate, boards, rollers];
  for (const mesh of solid) mesh.renderOrder = 5;
  for (const mesh of [...solid, glow]) mesh.frustumCulled = false;
  group.add(...solid, stream.mesh, glow);

  const turn = new Matrix4().makeRotationX(PITCH);
  const slant = new Matrix4().set(1, 0, SLANT, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  const view = new Matrix4().multiplyMatrices(turn, slant);
  const place = new Matrix4();
  const at = new Vector3();

  return {
    group,
    stream,
    power,
    pulled,
    /** Build the machine for another width. */
    fit(track: Track, columns: readonly number[]) {
      const [, drum, out, counter] = columns as [number, number, number, number];
      const step = (out + counter) / 2;
      way.uTrack.value?.dispose();
      way.uTrack.value = trackTexture(track);
      way.uWay.value.set(track.count, track.step);
      const { tray, lamp } = track.stations;
      stream.mesh.material.uniforms.uLamp!.value = lamp;
      const board = SHEET.length + 0.14;
      const deep = SHEET.width + 0.16;
      boxes.made.aBox!.array.set([
        ...[tray, -0.035, board, 0.05],
        ...[track.stations.out, -0.035, board, 0.05],
        ...[track.stations.counter, -0.045, board + 0.1, 0.07],
        ...[drum, DRUM.y + DRUM.radius + 0.17, 0.26, 0.13],
        ...[drum, -0.78, 2.1, 0.12],
      ]);
      boxes.made.aKind!.array.set([
        ...[0, deep, 1],
        ...[0, deep, 1],
        ...[0, deep + 0.1, 1.15],
        ...[1, deep + 0.1, 0.8],
        ...[1, deep, 0.75],
      ]);
      const list = rollersOf(drum, step);
      rolls.made.aRoll!.array.set(list.flatMap(({ x, y, radius, kind }) => [x, y, radius, kind]));
      rolls.made.aSpin!.array.set(list.flatMap(({ turns }) => [deep + 0.04, turns]));
      for (const attribute of [...Object.values(boxes.made), ...Object.values(rolls.made)])
        attribute.needsUpdate = true;
      plate.material.uniforms.uRolls!.value = list.flatMap(({ x, y, radius }) => [x, y, radius, 0]);
      plate.material.uniforms.uCentre!.value.set(drum, -0.1);
      plate.position.set(drum, -0.1, -deep / 2 - 0.06);
      glow.position.set(drum, DRUM.y + DRUM.radius + 0.03, 0);
    },
    /** Put the middle of the press on a place in the world. `scale` is half its height. */
    stand(x: number, y: number, z: number, scale: number) {
      place.makeScale(scale, scale, scale).setPosition(at.set(x, y, z));
      group.matrix.multiplyMatrices(place, view);
      group.matrixWorldNeedsUpdate = true;
    },
    dispose() {
      way.uTrack.value?.dispose();
      cylinder.dispose();
      for (const mesh of [plate, boards, rollers, stream.mesh, glow]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
