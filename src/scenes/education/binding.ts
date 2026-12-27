import {
  CanvasTexture,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector4,
  type ExtrudeGeometry,
} from 'three';
import { lerp, smoothstep } from '@/lib/math';
import { createPlateGeometry } from '@/stage/geometry/plate';
import { LAMP } from './paper';

/** Everything in page heights. */
const BOARD = { thick: 0.024, over: 0.02 } as const;
/** All pages together, and what is left on a side without any. */
export const BULK = 0.066;
const LEAST = 0.006;
/** Height of the inner side of the boards. The sheets are bound a little above it, at 0. */
export const BED = -0.044;

const CLOTH_VERTEX = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vNormalL;
varying vec3 vLocal;
varying vec3 vEye;
void main() {
  vLocal = position;
  vNormalL = normal;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vEye = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
/** Bookbinder's cloth with a title in foil that was pressed into it. */
const CLOTH_FRAGMENT = /* glsl */ `
uniform sampler2D uFoil;
uniform vec4 uStamp;   /* where on the picture this board is: offset and size, for the box of the board */
uniform vec2 uBoard;   /* size of the board */
varying vec3 vNormalW;
varying vec3 vNormalL;
varying vec3 vLocal;
varying vec3 vEye;
${LAMP}
void main() {
  vec2 q = abs(vNormalL.z) > 0.6 ? vLocal.xy : abs(vNormalL.y) > 0.6 ? vLocal.xz : vLocal.yz;
  vec2 weave = q * 210.0;
  float near = smoothstep(0.62, 0.22, max(fwidth(weave.x), fwidth(weave.y)));
  vec2 thread = abs(fract(weave) - 0.5) * 2.0;
  float over = mod(floor(weave.x) + floor(weave.y), 2.0);
  float cloth = mix(0.5, mix(1.0 - thread.x * thread.x, 1.0 - thread.y * thread.y, over), near);
  float knots = mix(0.5, hash21(floor(weave * vec2(0.5, 1.0))), near);
  vec3 n = normalize(vNormalW);
  vec3 e = normalize(vEye);
  vec3 color = lit(vec3(0.045, 0.265, 0.195) * (0.80 + 0.26 * cloth + 0.14 * knots), n);
  color += vec3(0.10, 0.30, 0.22) * pow(1.0 - abs(dot(n, e)), 3.0) * 0.5;

  float stamp = 0.0;
  if (vNormalL.z > 0.7 && uStamp.z > 0.0) {
    vec2 uv = uStamp.xy + (vLocal.xy / uBoard + 0.5) * uStamp.zw;
    stamp = texture2D(uFoil, uv, -0.7).r;
    float edge = texture2D(uFoil, uv + vec2(0.0016, -0.0016), -0.7).r - texture2D(uFoil, uv - vec2(0.0016, -0.0016), -0.7).r;
    /* Silver foil: it mirrors the lamp in broad bands that run across it when the book turns. */
    vec3 r = reflect(-e, normalize(n + vec3(knots - 0.5, cloth - 0.5, 0.0) * 0.05));
    float band = r.x * 1.5 + r.y * 2.1 + vLocal.x * 0.75 + vLocal.y * 0.9;
    float shine = 0.42 + 0.34 * sin(band * 4.2 + 0.7) + 0.42 * pow(clamp(dot(r, normalize(vec3(-0.45, 0.62, 0.64))), 0.0, 1.0), 9.0);
    vec3 foil = mix(vec3(0.20, 0.27, 0.25), vec3(0.96, 1.0, 0.97), clamp(shine, 0.0, 1.0));
    color = mix(color, foil, stamp);
    color *= 1.0 - 0.5 * clamp(edge, 0.0, 1.0) * (1.0 - stamp);
    color += vec3(0.10, 0.20, 0.16) * clamp(-edge, 0.0, 1.0);
  }
  gl_FragColor = vec4(color, 1.0);
}
`;

const LINING_FRAGMENT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vLocal;
${LAMP}
void main() {
  vec2 k = vLocal.xy * vec2(17.0, 18.0);
  k.x += 0.5 * mod(floor(k.y), 2.0);
  vec2 c = fract(k) - 0.5;
  float leaf = smoothstep(0.02, -0.02, max(length(c - vec2(0.12, 0.0)), length(c + vec2(0.12, 0.0))) - 0.27);
  gl_FragColor = vec4(lit(mix(vec3(0.075, 0.235, 0.175), vec3(0.17, 0.40, 0.30), leaf * 0.7), normalize(vNormalW)), 1.0);
}
`;

const SHADOW_FRAGMENT = /* glsl */ `
uniform vec4 uBox;    /* half size of what stands above, softness, strength */
varying vec3 vLocal;
void main() {
  vec2 d = abs(vLocal.xy) - uBox.xy;
  float away = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  float shade = smoothstep(uBox.z, -uBox.z * 0.7, away);
  gl_FragColor = vec4(0.004, 0.010, 0.008, shade * shade * uBox.w);
}
`;

/** Title, years and a frame, white on black. The left part belongs to the cover, the strip on the right to the spine. */
export function stampCover(title: string, years: string): CanvasTexture {
  const [width, height, spine] = [768, 1024, 128];
  const canvas = document.createElement('canvas');
  canvas.width = width + spine;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, height);
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineWidth = 7;
  g.strokeRect(56, 56, width - 112, height - 112);
  g.lineWidth = 2;
  g.strokeRect(72, 72, width - 144, height - 144);
  const serif = "Georgia, 'Times New Roman', serif";
  g.textBaseline = 'alphabetic';
  g.textAlign = 'center';
  g.letterSpacing = '-3px';
  let size = 142;
  do g.font = `500 ${size}px ${serif}`;
  while (g.measureText(title).width > width - 210 && (size -= 4) > 30);
  g.fillText(title, width / 2, 330);
  g.letterSpacing = '1px';
  g.font = `400 40px ${serif}`;
  g.fillText(years, width / 2, height - 150);
  /* The same open book as on the way here, as two lines and a fold. */
  g.save();
  g.translate(width / 2, 590);
  g.lineWidth = 7;
  g.lineJoin = g.lineCap = 'round';
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(0, -52);
    g.bezierCurveTo(side * 40, -86, side * 104, -84, side * 142, -66);
    g.lineTo(side * 142, 70);
    g.bezierCurveTo(side * 104, 52, side * 40, 50, 0, 84);
    g.closePath();
    g.stroke();
    g.lineWidth = 3;
    for (const y of [-34, -4, 26]) {
      g.beginPath();
      g.moveTo(side * 30, y - 16);
      g.bezierCurveTo(side * 58, y - 27, side * 90, y - 28, side * 114, y - 20);
      g.stroke();
    }
    g.lineWidth = 7;
  }
  g.restore();
  /* The spine reads from the head down. */
  g.save();
  g.translate(width + spine / 2, height / 2);
  g.rotate(Math.PI / 2);
  g.font = `500 62px ${serif}`;
  g.textBaseline = 'middle';
  g.fillText(title, 0, 4);
  g.restore();
  g.lineWidth = 4;
  for (const y of [84, 100, height - 84, height - 100]) {
    g.beginPath();
    g.moveTo(width + 14, y);
    g.lineTo(width + spine - 14, y);
    g.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  return texture;
}
const PICTURE = { cover: new Vector4(0, 0, 768 / 896, 1), spine: new Vector4(768 / 896, 0, 128 / 896, 1) };

/**
 * Two boards and a spine between them, hinged like in a real binding: the front board turns around the edge of the
 * spine, and the spine turns around the edge of the back board until all three lie flat.
 */
export function createBinding() {
  const foil = { value: null as CanvasTexture | null };
  const cloth = (stamp?: Vector4): ShaderMaterial =>
    new ShaderMaterial({
      name: 'book-cloth',
      vertexShader: CLOTH_VERTEX,
      fragmentShader: CLOTH_FRAGMENT,
      toneMapped: false,
      uniforms: {
        uFoil: foil,
        uStamp: { value: stamp ?? new Vector4() },
        uBoard: { value: { x: 1, y: 1 } },
      },
    });
  const lining = new ShaderMaterial({
    name: 'book-lining',
    vertexShader: CLOTH_VERTEX,
    fragmentShader: LINING_FRAGMENT,
    toneMapped: false,
  });
  const materials = { front: cloth(PICTURE.cover), back: cloth(), spine: cloth(PICTURE.spine), lining };
  const flat = new PlaneGeometry(1, 1);
  const front = new Group();
  const back = new Group();
  const spine = new Group();
  let plates: ExtrudeGeometry[] = [];
  const empty = new PlaneGeometry(1, 1);
  const boards = {
    front: new Mesh<ExtrudeGeometry | PlaneGeometry, ShaderMaterial>(empty, materials.front),
    back: new Mesh<ExtrudeGeometry | PlaneGeometry, ShaderMaterial>(empty, materials.back),
    spine: new Mesh<ExtrudeGeometry | PlaneGeometry, ShaderMaterial>(empty, materials.spine),
  };
  const linings = [new Mesh(flat, lining), new Mesh(flat, lining)] as const;
  front.add(boards.front, linings[0]);
  back.add(boards.back, linings[1]);
  spine.add(boards.spine);

  const shade = (): Mesh<PlaneGeometry, ShaderMaterial> => {
    const mesh = new Mesh(
      flat,
      new ShaderMaterial({
        name: 'book-shadow',
        vertexShader:
          'uniform vec2 uSize; varying vec3 vLocal; void main() { vLocal = vec3(position.xy * uSize, 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(vLocal, 1.0); }',
        fragmentShader: SHADOW_FRAGMENT,
        uniforms: { uSize: { value: { x: 4, y: 3 } }, uBox: { value: new Vector4(0.4, 0.5, 0.2, 0) } },
        transparent: true,
        depthWrite: false,
        blending: NormalBlending,
        toneMapped: false,
        side: 2,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return mesh;
  };
  /** Below the open book, and under the foot of the standing one. */
  const under = shade();
  const foot = shade();
  foot.rotation.x = -Math.PI / 2;

  const reach = BULK + LEAST + BOARD.thick;
  let wide = 0;
  return {
    group: [front, back, spine] as const,
    under,
    foot,
    foil,
    /** Cut the boards for pages of this width. */
    fit(width: number): void {
      if (Math.abs(width - wide) < 0.004) return;
      wide = width;
      const [w, h] = [width + BOARD.over, 1 + BOARD.over * 2];
      for (const plate of plates) plate.dispose();
      const board = createPlateGeometry(w / 2, h / 2, 0.014, BOARD.thick, 0.007, 6);
      const strip = createPlateGeometry(reach / 2 + 0.01, h / 2, 0.012, BOARD.thick, 0.01, 6);
      plates = [board, strip];
      boards.front.geometry = boards.back.geometry = board;
      boards.spine.geometry = strip;
      materials.front.uniforms.uBoard!.value = materials.back.uniforms.uBoard!.value = { x: w, y: h };
      materials.spine.uniforms.uBoard!.value = { x: reach + 0.02, y: h };
      boards.front.position.set(w / 2, 0, 0);
      boards.back.position.set(w / 2, 0, 0);
      boards.spine.position.set(reach / 2, 0, 0);
      for (const [i, face] of linings.entries()) {
        face.scale.set(w - 0.035, h - 0.035, 1);
        face.position.set(w / 2, 0, (i === 0 ? -1 : 1) * (BOARD.thick / 2 + 0.0006));
        face.rotation.y = i === 0 ? Math.PI : 0;
      }
    },
    /** `angle` of the front board: 0 is shut, PI lies open on the left. Returns where its outer edge is. */
    turn(angle: number): { x: number; z: number } {
      const open = angle / Math.PI;
      const start = (reach / 2) * smoothstep(0.35, 1, open);
      const low = BED - BOARD.thick / 2;
      const lean = (Math.PI / 2) * (1 + open);
      back.position.set(start, 0, low);
      spine.position.set(start, 0, low);
      spine.rotation.y = -lean;
      front.position.set(start + Math.cos(lean) * reach, 0, low + Math.sin(lean) * reach);
      front.rotation.y = -angle;
      return {
        x: front.position.x + Math.cos(angle) * (wide + BOARD.over),
        z: front.position.z + Math.sin(angle) * (wide + BOARD.over),
      };
    },
    /** Height of the pages on both sides when this share of them has been turned. */
    levels: (turned: number): { right: number; left: number } => ({
      right: BED + lerp(BULK, 0, turned) + LEAST,
      left: BED + lerp(0, BULK, turned) + LEAST,
    }),
    dispose(): void {
      for (const plate of plates) plate.dispose();
      flat.dispose();
      empty.dispose();
      foil.value?.dispose();
      for (const material of Object.values(materials)) material.dispose();
      under.material.dispose();
      foot.material.dispose();
    },
  };
}
