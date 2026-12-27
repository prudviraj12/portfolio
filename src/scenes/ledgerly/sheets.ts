import { Mesh, PlaneGeometry, ShaderMaterial, Vector4, type Texture } from 'three';
import { printPaper } from './paper';
import { room, ROOM } from './hall';

/** Messages on the printed record. */
export const LINES = 7;

const NOISE = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float grain(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
`;

/** Everything below is measured in CSS pixels from the upper left corner of the window. */
const PAPER_VERTEX = /* glsl */ `
uniform vec4 uRect;    /* centre and size */
uniform vec2 uWindow;
uniform float uUnit;
varying vec2 vP;
varying float vLift;
void main() {
  vP = vec2(position.x + 0.5, 0.5 - position.y);
  float end = min(vP.y, 1.0 - vP.y) * uRect.w;
  /* Fresh from the roll, both ends still want to curl up. */
  float lift = exp(-end / 46.0);
  vLift = lift * (vP.y < 0.5 ? -1.0 : 1.0);
  vec2 px = uRect.xy + position.xy * vec2(uRect.z, -uRect.w);
  vec3 w = vec3((px.x - uWindow.x * 0.5) * uUnit, (uWindow.y * 0.5 - px.y) * uUnit, lift * 30.0 * uUnit);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;
const RECEIPT_FRAGMENT = /* glsl */ `
${ROOM}
uniform sampler2D uInk;
uniform vec4 uRect;
varying vec2 vP;
varying float vLift;
${NOISE}
void main() {
  vec2 px = vP * uRect.zw;
  /* Torn off along the little teeth of the printer. */
  float tooth = abs(fract(px.x / 13.0) - 0.5) * 13.0;
  float edge = min(px.y, uRect.w - px.y) - tooth;
  float alpha = smoothstep(-0.6, 0.6, edge);
  if (alpha < 0.004) discard;

  float fibre = grain(px * vec2(0.55, 0.9)) * 0.5 + grain(px * 2.3) * 0.5;
  vec3 stock = vec3(0.905, 0.862, 0.760) * (0.965 + 0.055 * fibre);
  float ink = 1.0 - texture2D(uInk, vec2(vP.x, 1.0 - vP.y)).r;
  ink *= 0.90 + 0.10 * grain(px * 1.7 + 9.0);
  vec3 color = mix(stock, vec3(0.020, 0.024, 0.026), ink);

  /* Room light from the upper left, then the scanner's own light, which falls off quickly. */
  float light = 0.50 + 0.10 * (1.0 - vP.x) - 0.16 * vLift;
  float d = (uRect.y - uRect.w * 0.5 + px.y - uBar.y);
  float close = 1.0 / (1.0 + d * d / 1500.0), wide = 1.0 / (1.0 + d * d / 52000.0);
  vec3 lamp = vec3(0.93, 1.0, 0.95) * close * 1.05 + vec3(0.58, 1.0, 0.78) * wide * 0.34;
  /* Under the bar itself nothing is seen. */
  float under = smoothstep(13.0, 3.0, abs(d)) * uBar.w;
  color *= light + lamp * uBar.w;
  color *= 1.0 - 0.55 * under;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}
`;

/** Endless paper from an accounting office: green bars, holes for the tractor, a fold every few lines. */
const RECORD_FRAGMENT = /* glsl */ `
${ROOM}
uniform sampler2D uInk;
uniform vec4 uRect;
uniform vec4 uGrid;            /* left edge and width of the columns, end of the head, start of the foot */
uniform vec4 uRows[${LINES}];  /* height of the line, where it starts and ends, upper edge of the row */
uniform float uDrawn[${LINES}];
uniform float uWide;           /* 1 with columns, 0 as a list */
uniform vec4 uCoin;            /* centre, radius, 1 while it is there */
varying vec2 vP;
varying float vLift;
${NOISE}
void main() {
  vec2 px = vP * uRect.zw;
  float strip = mix(20.0, 34.0, uWide);
  float side = min(px.x, uRect.z - px.x);
  vec2 hole = vec2(side - strip * 0.5, (fract(px.y / 38.0) - 0.5) * 38.0);
  float punched = length(hole) - strip * 0.19;
  float ends = min(px.y, uRect.w - px.y) - 1.4 * abs(fract(px.x / 5.0) - 0.5);
  float alpha = smoothstep(-0.6, 0.6, min(ends, punched));
  if (alpha < 0.004) discard;

  float fibre = grain(px * vec2(0.55, 0.9)) * 0.5 + grain(px * 2.3) * 0.5;
  vec3 color = vec3(0.905, 0.868, 0.775) * (0.965 + 0.055 * fibre);

  /* Which line of the record is this? */
  int row = -1;
  for (int i = 0; i < ${LINES}; i++) if (px.y > uRows[i].w) row = i;
  if (px.y > uGrid.w) row = -1;
  float inside = step(strip + 1.0, side);
  float reveal = 1.0;
  float stroke = 0.0;
  if (row >= 0) {
    vec4 line = uRows[row];
    float drawn = uDrawn[row];
    if (mod(float(row), 2.0) < 0.5) color *= mix(vec3(1.0), vec3(0.735, 0.885, 0.755), inside);
    float tip = mix(line.y, line.z, drawn);
    float way = sign(line.z - line.y);
    if (uWide > 0.5) {
      reveal = smoothstep(16.0, -14.0, (px.x - tip) * way) * step(0.001, drawn);
      float along = step(0.0, (px.x - line.y) * way) * step(0.0, (tip - px.x) * way);
      stroke = along * smoothstep(2.1, 1.1, abs(px.y - line.x));
      stroke = max(stroke, smoothstep(5.4, 4.4, length(px - vec2(line.y, line.x))) * step(0.001, drawn));
      stroke = max(stroke, smoothstep(6.4, 5.4, length(px - vec2(tip, line.x))) * step(0.001, drawn));
    } else reveal = smoothstep(0.1, 0.7, drawn);
    /* Red margins: one for every part that takes part. */
    float lane = (px.x - uGrid.x) / uGrid.y * 4.0;
    float red = smoothstep(1.2, 0.4, abs(fract(lane) - 0.5) * uGrid.y * 0.25) * uWide * step(0.0, lane) * step(lane, 4.0);
    color = mix(color, vec3(0.62, 0.135, 0.10), red * 0.55);
  }
  float perforation = smoothstep(1.1, 0.3, abs(side - strip)) * step(0.45, fract(px.y / 6.0));
  color *= 1.0 - 0.30 * perforation;

  float ink = (1.0 - texture2D(uInk, vec2(vP.x, 1.0 - vP.y)).r) * reveal;
  ink *= 0.90 + 0.10 * grain(px * 1.7 + 9.0);
  color = mix(color, vec3(0.016, 0.022, 0.020), ink);
  color = mix(color, vec3(0.006, 0.150, 0.080), stroke * 0.94);

  /* Folded like a fan: every second panel leans a little out of the light. */
  float panel = px.y / max(uRect.w / 3.0, 200.0);
  float lean = abs(fract(panel * 0.5) - 0.5) * 2.0;
  float crease = smoothstep(0.012, 0.0, abs(fract(panel + 0.5) - 0.5));
  float light = 0.60 + 0.12 * (1.0 - vP.x) + 0.085 * lean - 0.13 * vLift - 0.09 * crease;
  vec2 at = uRect.xy - uRect.zw * 0.5 + px;
  vec2 c = at - uCoin.xy;
  float r = uCoin.z;
  float shadow = smoothstep(1.5, 0.35, length((c - vec2(r * 0.30, r * 0.42)) / r));
  light *= 1.0 - 0.62 * shadow * uCoin.w;
  color *= light + vec3(0.30, 1.0, 0.62) * 0.34 * uCoin.w / (1.0 + dot(c, c) / (r * r * 5.0));
  color += vec3(0.70, 1.0, 0.86) * glare(at) * 0.55 * color;
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}
`;

export interface Sheet {
  id: string;
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  element: HTMLElement | null;
  /** What has been printed at which size. */
  key: string;
}

/** Papers of the page: two receipts and the record. Found in the page by `data-receipt`. */
export function createSheets(unit: { value: number }) {
  const plane = new PlaneGeometry(1, 1, 1, 64);
  const record = {
    uGrid: { value: new Vector4() },
    uRows: { value: Array.from({ length: LINES }, () => new Vector4()) },
    uDrawn: { value: new Array<number>(LINES).fill(0) },
    uWide: { value: 1 },
    uCoin: { value: new Vector4(0, 0, 1, 0) },
  };
  const sheet = (id: string, own: ShaderMaterial['uniforms'], fragmentShader: string): Sheet => {
    const mesh = new Mesh(
      plane,
      new ShaderMaterial({
        name: id === 'record' ? 'record' : 'receipt',
        vertexShader: PAPER_VERTEX,
        fragmentShader,
        uniforms: {
          ...room,
          ...own,
          uUnit: unit,
          uInk: { value: null as Texture | null },
          uRect: { value: new Vector4() },
        },
        transparent: true,
        toneMapped: false,
        depthTest: false,
        depthWrite: false,
      }),
    );
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return { id, mesh, element: null, key: '' };
  };
  const sheets = [
    sheet('reading', {}, RECEIPT_FRAGMENT),
    sheet('claim', {}, RECEIPT_FRAGMENT),
    sheet('record', record, RECORD_FRAGMENT),
  ];

  /** Where the rows of the record are. Read together with printing it, so both always agree. */
  const survey = (element: HTMLElement, frame: DOMRect): void => {
    const list = element.querySelector<HTMLElement>('[data-rows]')!.getBoundingClientRect();
    record.uGrid.value.set(list.left - frame.left, list.width, list.top - frame.top, list.bottom - frame.top);
    element.querySelectorAll<HTMLElement>('[data-line]').forEach((row, i) => {
      const box = row.getBoundingClientRect();
      const line = row.querySelector('i')!.getBoundingClientRect();
      const [from, to] = 'back' in row.dataset ? [box.right, box.left] : [box.left, box.right];
      record.uRows.value[i]?.set(
        line.top + line.height / 2 - frame.top,
        from - frame.left,
        to - frame.left,
        box.top - frame.top,
      );
    });
  };

  return {
    sheets,
    record,
    /** Follow the element, and print it again when its words or its size have changed. */
    follow(item: Sheet, rect: DOMRect): void {
      const { element, mesh } = item;
      if (!element) return;
      const u = mesh.material.uniforms;
      const key = `${element.dataset.print} ${Math.round(rect.width)} ${Math.round(rect.height)}`;
      if (key !== item.key) {
        item.key = key;
        (u.uInk!.value as Texture | null)?.dispose();
        u.uInk!.value = printPaper(element, Math.min(window.devicePixelRatio || 1, 2) * 1.25);
        if (item.id === 'record') survey(element, rect);
        element.dataset.drawn = 'true';
      }
      (u.uRect!.value as Vector4).set(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        rect.width,
        rect.height,
      );
    },
    dispose(): void {
      for (const { element, mesh } of sheets) {
        element?.removeAttribute('data-drawn');
        (mesh.material.uniforms.uInk!.value as Texture | null)?.dispose();
        mesh.material.dispose();
      }
      plane.dispose();
    },
  };
}
