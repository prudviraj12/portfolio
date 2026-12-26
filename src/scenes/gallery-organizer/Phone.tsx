'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  ShapeGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  type ShaderMaterial,
} from 'three';
import { ARRIVED } from '@/features/projects/gallery-organizer/journey';
import { photoSource, SAMPLE_PHOTOS } from '@/features/projects/gallery-organizer/photos';
import { clamp, easeInOutCubic, easeOutCubic, lerp, progressBetween, smoothstep } from '@/lib/math';
import { createPlateGeometry, roundedRect } from '@/stage/geometry/plate';
import { getProgress, placeOf, pointer, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { createChromeMaterial } from '@/stage/materials/chrome';
import { CAMERA } from '@/stage/runtime/frame';
import { stageState } from '@/stage/store';
import { useTakeover } from '@/stage/takeover';
import type { Light } from './light';
import { createGlassMaterial, createHaloMaterial, createPrintMaterial, drawBar } from './materials';

/** Same proportions as the phone that the metal forms, so the two can trade places. */
const BODY = { x: 0.455, y: 0.905, z: 0.1, depth: 0.15 };
const GLASS = new Vector2(0.872, 1.772);
const SCREEN = new Vector2(0.836, 1.736);
const FACE = BODY.z + BODY.depth / 2 + 0.002;

/** Loose prints: place in the window (0 to 1), distance towards the visitor, size, roll and yaw. */
type Float = readonly [x: number, y: number, z: number, size: number, roll: number, yaw: number];
const WIDE: readonly Float[] = [
  [0.95, 0.31, 1.05, 0.98, -0.16, -0.3],
  [0.5, 0.27, -1.5, 0.9, 0.14, 0.34],
  [0.545, 0.765, 0.35, 0.72, -0.13, 0.3],
  [0.885, 0.76, 0.9, 0.84, 0.12, -0.36],
  [0.83, 0.2, -1.3, 0.56, 0.24, -0.2],
  [0.99, 0.56, -0.9, 0.72, -0.1, -0.5],
  [0.49, 0.5, -2.6, 0.64, -0.07, 0.4],
  [0.985, 1, 1.7, 0.92, -0.2, -0.2],
  [0.605, 0.2, -0.7, 0.54, -0.2, 0.2],
  [0.775, 0.93, -1.8, 0.66, 0.1, -0.1],
];
const TALL: readonly Float[] = [
  [0.92, 0.2, 0.7, 0.54, -0.16, -0.3],
  [0.09, 0.22, -0.8, 0.52, 0.14, 0.34],
  [0.13, 0.42, 0.6, 0.42, 0.13, 0.3],
  [0.9, 0.42, 0.5, 0.42, -0.12, -0.36],
  [0.74, 0.17, -1.6, 0.32, 0.24, -0.2],
  [0.99, 0.32, -1, 0.38, 0.1, -0.5],
  [0.02, 0.32, -1.4, 0.36, -0.07, 0.4],
  [0.78, 0.5, -1.4, 0.32, -0.2, -0.2],
  [0.3, 0.17, -1.4, 0.32, -0.2, 0.2],
  [0.27, 0.5, -1.8, 0.36, 0.1, -0.1],
];

interface Print {
  id: string;
  aspect: number;
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  element: HTMLElement | null;
}

const flat = new Quaternion();
const turned = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
const upright = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2);
const restPosition = new Vector3();
const restRotation = new Quaternion();
const fullPosition = new Vector3();
const local = new Vector3();
const free = new Vector3();
const landed = new Vector3();
const freeTurn = new Quaternion();
const landedTurn = new Quaternion();
const turn = new Quaternion();
const euler = new Euler();

function build() {
  const phone = new Group();
  const chrome = createChromeMaterial({ tint: '#E6E0F5', rough: 0.06, dome: 0.2 });
  const bodyGeometry = createPlateGeometry(BODY.x, BODY.y, 0.135, BODY.depth, 0.04, 20);
  const body = new Mesh(bodyGeometry, chrome);
  body.position.z = BODY.z;
  const keyGeometry = createPlateGeometry(0.012, 0.075, 0.012, 0.035, 0.01, 6);
  const keys = [0.34, 0.12].map((y, i) => {
    const key = new Mesh(keyGeometry, chrome);
    key.position.set(BODY.x + 0.004, y, BODY.z);
    key.scale.y = i ? 1 : 1.7;
    return key;
  });
  const plane = new PlaneGeometry(1, 1, 16, 1);
  const glass = new Mesh(plane, createGlassMaterial(GLASS, SCREEN));
  glass.position.z = FACE;
  glass.renderOrder = 5;
  /* Keeps the body from being drawn where the screen is, so the room can be seen through it once it is clear. */
  const holeGeometry = new ShapeGeometry(roundedRect(SCREEN.x / 2, SCREEN.y / 2, 0.098), 12);
  const hole = new Mesh(holeGeometry, new MeshBasicMaterial({ colorWrite: false }));
  hole.position.z = FACE;
  hole.renderOrder = -50;
  const halo = new Mesh(plane, createHaloMaterial());
  halo.scale.set(3.4, 3.4, 1);
  halo.position.z = -0.6;
  halo.renderOrder = 1;
  phone.add(hole, halo, body, ...keys, glass);

  const prints = SAMPLE_PHOTOS.map((photo): Print => {
    const mesh = new Mesh(plane, createPrintMaterial(photo.width / photo.height));
    mesh.frustumCulled = false;
    return { id: photo.id, aspect: photo.width / photo.height, mesh, element: null };
  });
  const root = new Group();
  root.add(phone, ...prints.map((print) => print.mesh));
  root.visible = false;
  return {
    root,
    phone,
    hole,
    glass,
    halo,
    prints,
    dispose() {
      for (const item of [
        chrome,
        bodyGeometry,
        keyGeometry,
        plane,
        holeGeometry,
        hole.material,
        glass.material,
        halo.material,
      ])
        item.dispose();
      for (const print of prints) print.mesh.material.dispose();
    },
  };
}

/**
 * Phone and prints. The visitor's scrolling carries the prints onto the screen. Then the light drains out of it, it
 * becomes a window into the room behind, and grows until the visitor has passed through.
 */
export function Phone({ light }: { light: Light }) {
  const world = useMemo(() => build(), []);
  const gl = useThree((state) => state.gl);
  const compiled = useCompiled(world.root);
  const taken = useTakeover({ shape: 'phone', ready: compiled });

  useEffect(() => {
    let live = true;
    const loader = new TextureLoader();
    const loaded = world.prints.map(async (print) => {
      const texture = await loader.loadAsync(photoSource(print.id, true));
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 8;
      if (!live) return texture.dispose();
      /* Upload while nothing depends on it, not in the middle of a movement. */
      gl.initTexture(texture);
      print.mesh.material.uniforms.uMap!.value = texture;
      stageLoop.poke();
    });
    void Promise.allSettled(loaded);
    void document.fonts.ready.then(() => {
      if (!live) return;
      world.glass.material.uniforms.uBar!.value = drawBar();
      stageLoop.poke();
    });
    return () => {
      live = false;
      stageLoop.hold('gallery', false);
      world.glass.material.uniforms.uBar!.value?.dispose();
      for (const print of world.prints) print.mesh.material.uniforms.uMap!.value?.dispose();
      world.dispose();
    };
  }, [world, gl]);

  useStageFrame(({ time, width, height, unitsPerPixel: unit }) => {
    const { root, phone, hole, glass, halo, prints } = world;
    const { director } = stage;
    const { motion, phase, preview } = stageState();
    const calm = motion === 'reduced';
    const p = calm ? 0 : getProgress('gallery-opening');
    /* The metal may already be another project's form further down. The phone stays where it stood. */
    const here = (placeOf('gallery-phone')?.getBoundingClientRect().bottom ?? 0) > -height * 0.2;
    root.visible = Boolean(director) && compiled.current && taken.current > 0 && here && p < ARRIVED + 0.03;
    const portal = light.uPortal.value;
    portal.set(0, 0, 0.0005, 0.0005);
    /* The prints drift only while the visitor is outside. */
    stageLoop.hold('gallery', root.visible && !calm && phase === 'idle' && !preview && p < 0.3);
    if (!root.visible || !director) return;

    const wide = width > height;
    const { position, rotation, scale } = director.transform;
    const zoom = easeInOutCubic(progressBetween(p, 0.4, ARRIVED - 0.02));
    const face = smoothstep(0.1, 0.42, p);
    const roll = easeInOutCubic(progressBetween(p, 0.4, 0.68));

    /* The pose in which the screen covers the window, seen straight on, with its surface at the page's depth. */
    const [across, along] = wide ? [height, width] : [width, height];
    const full = Math.max(across / (SCREEN.x - 0.075), along / (SCREEN.y - 0.075)) * unit;
    fullPosition.set(0, 0, -FACE * full);
    restPosition.copy(position);
    restRotation.setFromEuler(euler.set(rotation.x, rotation.y, rotation.z));
    /* Growing evenly for the eye means growing by a constant factor, not by a constant amount. */
    const rest = scale * (1 + 0.12 * face);
    const size = rest * (full / rest) ** zoom;
    phone.scale.setScalar(size);
    /* Once the words have gone, the phone takes the middle of the window. */
    restPosition.x *= 1 - face;
    restPosition.y *= 1 - face * 0.6;
    phone.position.lerpVectors(restPosition, fullPosition, easeOutCubic(zoom));
    phone.position.z = lerp(restPosition.z * (1 - face), fullPosition.z, zoom);
    phone.quaternion.copy(restRotation).slerp(flat, face);
    if (wide) phone.quaternion.slerp(turned, roll);
    phone.updateMatrix();

    const g = glass.material.uniforms;
    g.uBarShown!.value = 1 - smoothstep(0.4, 0.5, p);
    g.uInside!.value = smoothstep(0.3, 0.55, p);
    g.uOn!.value = smoothstep(0.15, 0.7, taken.current);
    const clear = smoothstep(0.45, 0.68, p);
    g.uClear!.value = clear;
    hole.visible = clear > 0;
    if (clear > 0) {
      /* By now it faces the visitor, so its screen is a plain turned rectangle in the window. */
      const depth = phone.position.z + FACE * size;
      const seen = (CAMERA.distance / (CAMERA.distance - depth)) * (2 / (height * unit));
      const angle = wide ? (Math.PI / 2) * roll : 0;
      portal.set(
        phone.position.x * seen,
        phone.position.y * seen,
        (SCREEN.x / 2) * size * seen,
        (SCREEN.y / 2) * size * seen,
      );
      light.uPortalTurn.value.set(Math.cos(angle), Math.sin(angle), 0.098 * size * seen, 0);
    }
    halo.material.uniforms.uAmount!.value = 0.3 * taken.current * (1 - smoothstep(0.45, 0.6, p));

    const places = wide ? WIDE : TALL;
    const reach = Math.min(height * 0.36, width * 0.34) * unit;
    prints.forEach((print, i) => {
      const { mesh } = print;
      const u = mesh.material.uniforms;
      mesh.visible = Boolean(u.uMap!.value);
      if (!mesh.visible) return;
      if (!print.element?.isConnected)
        print.element = document.querySelector<HTMLElement>(`[data-thumb="${print.id}"]`);

      /* 1. Outside: around the phone, each at its own distance. They come out from behind it at the start. */
      const [fx, fy, fz, fs, froll, fyaw] = places[i]!;
      const out = easeOutCubic(progressBetween(taken.current, 0.1 + i * 0.035, 0.6 + i * 0.035));
      const away = (CAMERA.distance - fz) / CAMERA.distance;
      const drift = calm ? 0 : 1;
      free.set(
        ((fx - 0.5) * width * unit + Math.sin(time * 0.31 + i * 2.1) * 0.035 * drift) * away +
          pointer.x * (0.05 + fz * 0.05) * drift,
        ((0.5 - fy) * height * unit + Math.sin(time * 0.43 + i * 1.3) * 0.05 * drift) * away +
          pointer.y * (0.03 + fz * 0.03) * drift,
        fz,
      );
      local
        .set((i % 2 ? 0.3 : -0.3) * scale, (0.3 - (i % 5) * 0.14) * scale, -0.25 * scale)
        .add(restPosition);
      free.lerpVectors(local, free, out);
      const long = fs * reach * lerp(0.55, 1, out);
      const freeWidth = print.aspect > 1 ? long : long * print.aspect;
      const freeHeight = freeWidth / print.aspect;
      freeTurn.setFromEuler(
        euler.set(
          0.1 * Math.sin(i * 3.1) + 0.05 * Math.sin(time * 0.37 + i) * drift,
          fyaw * out + 0.07 * Math.sin(time * 0.29 + i * 1.7) * drift,
          froll * lerp(2.2, 1, out),
        ),
      );

      /* 2. On the screen: a camera roll of three columns, which becomes the layout of the page while it grows. */
      const cell = 0.244;
      const flow = easeInOutCubic(progressBetween(p, 0.41 + i * 0.005, 0.69 + i * 0.005));
      local.set(((i % 3) - 1) * (cell + 0.012), 0.4 - Math.floor(i / 3) * (cell + 0.012), FACE + 0.004);
      landed.copy(local).applyMatrix4(phone.matrix);
      let landedWidth = cell * size;
      let landedHeight = cell * size;
      landedTurn.copy(phone.quaternion);
      let radius = 0.022 * size;
      if (flow > 0 && print.element) {
        /* Where the page keeps this picture, as a place on the screen of the phone in its final pose. */
        const rect = print.element.getBoundingClientRect();
        local.set(
          (rect.left + rect.width / 2 - width / 2) * unit,
          (height / 2 - rect.top - rect.height / 2) * unit,
          0,
        );
        local.sub(fullPosition).divideScalar(full);
        if (wide) local.applyQuaternion(upright);
        local.applyMatrix4(phone.matrix);
        landed.lerp(local, flow);
        const ratio = size / full;
        landedWidth = lerp(landedWidth, rect.width * unit * ratio, flow);
        landedHeight = lerp(landedHeight, rect.height * unit * ratio, flow);
        radius = lerp(radius, 12 * unit * ratio, flow);
        /* The phone turns, the pictures stay upright for whoever looks at them. */
        if (wide) landedTurn.multiply(turn.identity().slerp(upright, flow));
      }

      /* 3. The flight between the two, in an arc towards the visitor. */
      const land = progressBetween(p, 0.07 + i * 0.014, 0.27 + i * 0.014);
      const t = easeInOutCubic(land);
      mesh.position.lerpVectors(free, landed, t);
      mesh.position.z += Math.sin(Math.PI * t) * 0.75;
      mesh.quaternion.copy(freeTurn).slerp(landedTurn, t);
      (u.uSize!.value as Vector2).set(lerp(freeWidth, landedWidth, t), lerp(freeHeight, landedHeight, t));
      u.uRadius!.value = lerp(0.035 * long, radius, t);
      u.uBorder!.value = lerp(0.03, 0, smoothstep(0.55, 1, t)) * long;
      u.uCurl!.value = 0.05 * (1 - t) + 0.12 * Math.sin(Math.PI * t);
      u.uLoose!.value = 1 - smoothstep(0.7, 1, t);
      u.uBlur!.value = clamp(Math.abs(mesh.position.z - 0.1) * 1.5 - 0.7, 0, 2.6) * (1 - t);
      mesh.renderOrder = t > 0.98 ? 6 + i : fz > 0 || t > 0.02 ? 20 + fz : 2 + fz;
      mesh.material.depthTest = t < 0.98;
    });
  });

  return <primitive object={world.root} />;
}
