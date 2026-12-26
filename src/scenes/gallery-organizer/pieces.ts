import {
  CustomBlending,
  DataArrayTexture,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector4,
} from 'three';
import { photoSource, SAMPLE_PHOTOS } from '@/features/projects/gallery-organizer/photos';
import { linear } from '@/stage/metal/studioUniforms';
import { PORTAL, ROUNDED, type Light } from './light';

/** Panes that frost what is behind them, at the same time. */
export const FROSTED = 5;
/** Numbers per piece: place, turn, shape, look and crop, four each. */
export const STRIDE = 20;
const LAYER = 512;

const VERTEX = /* glsl */ `
attribute vec4 aPlace;   /* xyz, and how much of it is there */
attribute vec4 aTurn;    /* quaternion */
attribute vec4 aShape;   /* width and height of the picture, width of the glass around it, radius */
attribute vec4 aLook;    /* picture (-1 is glass alone), blur, haze, light in the glass or strength of the pane */
attribute vec4 aCrop;    /* centre, enlargement, proportions of the whole picture */
varying vec2 vP;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec4 vClip;
flat varying float vThere;
flat varying vec4 vShape;
flat varying vec4 vLook;
flat varying vec4 vCrop;
vec3 turned(vec3 v) { return v + 2.0 * cross(aTurn.xyz, cross(aTurn.xyz, v) + aTurn.w * v); }
void main() {
  /* Room for the blurred edge and for the shadow. */
  float spare = aShape.z + 0.05 + 0.05 * aLook.y;
  vP = position.xy * (aShape.xy + 2.0 * spare);
  vThere = aPlace.w;
  vShape = aShape;
  vLook = aLook;
  vCrop = aCrop;
  vWorld = turned(vec3(vP, 0.0)) + aPlace.xyz;
  vNormalW = turned(vec3(0.0, 0.0, 1.0));
  vClip = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  gl_Position = vClip;
}
`;

const FRAGMENT = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uPhotos;
uniform mat4 uFrost[${FROSTED}];
uniform vec4 uFrostShape[${FROSTED}];
uniform vec3 uHaze;
uniform float uAspect;
varying vec2 vP;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec4 vClip;
flat varying float vThere;
flat varying vec4 vShape;
flat varying vec4 vLook;
flat varying vec4 vCrop;
${ROUNDED}
${PORTAL}

/* Share of the frosted panes between the eye and this point. */
float frosted() {
  float sum = 0.0;
  for (int i = 0; i < ${FROSTED}; i++) {
    vec4 shape = uFrostShape[i];
    if (shape.w <= 0.0) continue;
    vec3 eye = (uFrost[i] * vec4(cameraPosition, 1.0)).xyz;
    vec3 at = (uFrost[i] * vec4(vWorld, 1.0)).xyz;
    if (at.z > -0.01) continue;
    vec2 hit = mix(eye, at, eye.z / (eye.z - at.z)).xy;
    float d = rounded(hit, shape.xy, shape.z);
    sum = max(sum, shape.w * (1.0 - smoothstep(-0.006, 0.0, d)));
  }
  return sum;
}

vec3 photograph(vec2 uv, float layer, float blur) {
  vec3 sharp = texture(uPhotos, vec3(uv, layer)).rgb;
  float own = log2(max(max(length(dFdx(uv)), length(dFdy(uv))) * ${LAYER}.0, 1.0));
  float lod = own + blur;
  float r = exp2(lod) / ${LAYER}.0 * 0.85;
  vec3 soft = textureLod(uPhotos, vec3(uv, layer), lod).rgb * 0.28;
  soft += textureLod(uPhotos, vec3(uv + vec2(r, r * 0.4), layer), lod).rgb * 0.18;
  soft += textureLod(uPhotos, vec3(uv + vec2(-r * 0.4, r), layer), lod).rgb * 0.18;
  soft += textureLod(uPhotos, vec3(uv + vec2(-r, -r * 0.4), layer), lod).rgb * 0.18;
  soft += textureLod(uPhotos, vec3(uv + vec2(r * 0.4, -r), layer), lod).rgb * 0.18;
  return mix(sharp, soft, smoothstep(0.0, 0.8, blur));
}

vec3 seen(vec3 c) { return linearToOutputTexel(vec4(c, 1.0)).rgb; }

void main() {
  float there = vThere * portal(vClip.xy / vClip.w * vec2(uAspect, 1.0), 0.004);
  if (there < 0.004) discard;
  bool pane = vLook.x < -0.5;

  float frost = pane ? 0.0 : frosted();
  float blur = vLook.y + 3.6 * frost;
  float d = rounded(vP, vShape.xy, vShape.w);
  float w = max(fwidth(d), 1e-4);
  float soft = w + 0.014 * blur;
  float edge = d - vShape.z;
  float inner = pane ? 0.0 : 1.0 - smoothstep(-soft, soft * 0.6, d);
  float body = 1.0 - smoothstep(-soft, soft * 0.4, edge);

  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  float key = clamp(dot(n, normalize(vec3(-0.5, 0.55, 0.72))), 0.0, 1.0);
  float gloss = pow(clamp(dot(reflect(-v, n), normalize(vec3(-0.35, 0.5, 0.8))), 0.0, 1.0), 22.0);

  /* The edge of the glass towards the light shines, the one away from it only a little. */
  vec2 q = abs(vP) - vShape.xy * 0.5 + vShape.w;
  vec2 out2 = (q.x > 0.0 && q.y > 0.0 ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0))) * sign(vP);
  float to = dot(out2, vec2(-0.5, 0.866));
  float lit = 0.22 + 0.78 * max(to, 0.0) * max(to, 0.0) + 0.3 * max(-to, 0.0);
  float line = (1.0 - smoothstep(0.0, 1.5 * w, abs(edge + 1.1 * w))) / (1.0 + blur * 1.6);
  float bevel = exp(-max(-edge, 0.0) / (pane ? 0.022 : 0.012)) * body;

  vec4 color;
  if (pane) {
    /* A large sheet: light from the upper left thins out across it, and one soft reflection moves with the visitor. */
    vec2 uv = vP / vShape.xy;
    float across = clamp(0.5 + uv.y * 0.55 - uv.x * 0.45, 0.0, 1.0);
    float band = smoothstep(0.16, 0.0, abs(uv.x * 0.8 + uv.y * 0.5 - 0.22 - (n.x - v.x) * 1.6));
    vec3 tone = mix(vec3(0.125, 0.092, 0.240), vec3(0.330, 0.270, 0.560), across * across);
    color = vec4(tone + vec3(0.10, 0.09, 0.14) * band * across, 1.0) * body * vLook.w;
    color.rgb += vec3(0.80, 0.74, 1.0) * (line * lit * 0.62 + bevel * lit * 0.16) * (0.4 + 0.6 * vLook.w);
    float under = (1.0 - smoothstep(-0.05, 0.045, rounded(vP + vec2(0.0, 0.03), vShape.xy, vShape.w))) * (1.0 - body);
    color.a = max(color.a, under * 0.3 * vLook.w);
  } else {
    vec2 frame = vShape.xy;
    float ratio = frame.x / frame.y;
    vec2 part = ratio > vCrop.w ? vec2(1.0, vCrop.w / ratio) : vec2(ratio / vCrop.w, 1.0);
    part /= vCrop.z;
    vec2 centre = clamp(vCrop.xy, part * 0.5, 1.0 - part * 0.5);
    vec2 uv = clamp(vP / frame, -0.5, 0.5) * part + centre;
    vec3 c = photograph(uv, vLook.x, blur);
    c = c * vec3(0.93, 0.90, 1.0) * (0.34 + 0.72 * key) + vec3(0.78, 0.72, 1.0) * gloss * 0.11;
    /* Distance fills with lavender, and so does frosted glass, which keeps whatever is written on it readable. */
    c = mix(c, uHaze, vLook.z);
    c = mix(c, uHaze * 0.75, frost * 0.62);
    vec3 glass = mix(vec3(0.36, 0.30, 0.58), vec3(0.62, 0.62, 0.98), vLook.w);
    float fill = mix(0.26, 0.46, vLook.w) * (1.0 - 0.5 * frost);
    color = vec4(seen(c) * inner, inner);
    float rest = (1.0 - inner) * body;
    color += vec4(glass * fill, fill) * rest;
    float shine = (1.0 - 0.72 * vLook.z) * (1.0 - 0.8 * frost);
    color.rgb += mix(vec3(0.82, 0.77, 1.0), vec3(0.72, 0.78, 1.0), vLook.w) * (line * lit * mix(0.66, 1.0, vLook.w) + bevel * rest * (0.18 + 0.5 * vLook.w)) * shine;
    float under = (1.0 - smoothstep(-0.03, 0.05, rounded(vP + vec2(-0.006, 0.022), vShape.xy + 2.0 * vShape.z, vShape.w + vShape.z))) * (1.0 - body);
    color.a += (1.0 - color.a) * under * 0.34;
  }
  gl_FragColor = color * there;
}
`;

const NAMES = ['aPlace', 'aTurn', 'aShape', 'aLook', 'aCrop'] as const;

/** All photographs and all panes of glass of the room, drawn at once from back to front. */
export function createPieces(count: number, light: Light) {
  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  geometry.setIndex(quad.getIndex());
  geometry.setAttribute('position', quad.getAttribute('position'));
  const data = new Float32Array(count * STRIDE);
  const buffer = new InstancedInterleavedBuffer(data, STRIDE, 1);
  buffer.setUsage(DynamicDrawUsage);
  NAMES.forEach((name, i) => geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, i * 4)));
  geometry.instanceCount = count;

  const photos = new DataArrayTexture(
    new Uint8Array(LAYER * LAYER * 4 * SAMPLE_PHOTOS.length),
    LAYER,
    LAYER,
    SAMPLE_PHOTOS.length,
  );
  photos.colorSpace = SRGBColorSpace;
  photos.minFilter = LinearMipmapLinearFilter;
  photos.magFilter = LinearFilter;
  photos.generateMipmaps = true;
  photos.anisotropy = 4;

  const material = new ShaderMaterial({
    name: 'gallery-pieces',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      uPortal: light.uPortal,
      uPortalTurn: light.uPortalTurn,
      uInside: light.uInside,
      uPhotos: { value: photos },
      uFrost: { value: Array.from({ length: FROSTED }, () => new Matrix4()) },
      uFrostShape: { value: Array.from({ length: FROSTED }, () => new Vector4()) },
      uHaze: { value: linear('#352964') },
      uAspect: { value: 1.6 },
    },
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.visible = false;
  return {
    mesh,
    data,
    buffer,
    photos,
    dispose(): void {
      quad.dispose();
      geometry.dispose();
      material.dispose();
      photos.dispose();
    },
  };
}
export type Pieces = ReturnType<typeof createPieces>;

/** Read the ten small files into one texture. Each picture fills its layer; the shader knows its proportions. */
export async function fillPhotos(photos: DataArrayTexture, wanted: () => boolean): Promise<boolean> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = LAYER;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return false;
  const bytes = photos.image.data as Uint8Array;
  for (const [i, { id }] of SAMPLE_PHOTOS.entries()) {
    const image = new Image();
    image.src = photoSource(id, true);
    await image.decode();
    if (!wanted()) return false;
    /* Upside down, because textures start at the bottom. */
    g.setTransform(1, 0, 0, -1, 0, LAYER);
    g.drawImage(image, 0, 0, LAYER, LAYER);
    bytes.set(g.getImageData(0, 0, LAYER, LAYER).data, i * LAYER * LAYER * 4);
  }
  photos.needsUpdate = true;
  return true;
}
