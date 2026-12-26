'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  Euler,
  Group,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type ExtrudeGeometry,
  type ShaderMaterial,
} from 'three';
import { clamp, damp, easeInOutCubic, easeOutCubic, lerp, smoothstep, Spring } from '@/lib/math';
import { pullOf, shareInView } from '@/features/projects/overview/formation';
import { isProjectKey, useOverview } from '@/features/projects/overview/overviewStore';
import { Backdrop } from '@/stage/Backdrop';
import { createPlateGeometry } from '@/stage/geometry/plate';
import { placeOf, pointer, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { linear } from '@/stage/metal/studioUniforms';
import { CAMERA } from '@/stage/runtime/frame';
import { stageState, useStage } from '@/stage/store';
import { engraving } from '@/stage/textures/signedMask';
import { PROJECT_KEYS, STAGE_THEMES, type ProjectKey } from '@/stage/themes';
import {
  createPlateLights,
  createPlateMaterial,
  HALF,
  THICKNESS,
  type PlateLights,
  type PlateUniforms,
} from './plate';
import { createRoomUniforms, lineAt, ROOM, type RoomUniforms } from './room';

const FACE_OFFSET = 0.63;

/** Outward direction of each face: the middle of the net faces the visitor. */
const FACE_NORMALS: Record<ProjectKey, readonly [number, number, number]> = {
  'opd-triage': [0, 1, 0],
  'gallery-organizer': [0, 0, -1],
  'freelens-ai': [-1, 0, 0],
  ledgerly: [0, 0, 1],
  'coaltrack-ai': [1, 0, 0],
  'digital-xerox': [0, -1, 0],
};

/** The order in which the faces leave the cube. */
const LEAVING: readonly ProjectKey[] = [
  'ledgerly',
  'freelens-ai',
  'coaltrack-ai',
  'digital-xerox',
  'opd-triage',
  'gallery-organizer',
];
const DELAY = 0.062;

interface Plate {
  key: ProjectKey;
  mesh: Mesh<ExtrudeGeometry, ShaderMaterial>;
  uniforms: PlateUniforms;
  facePosition: Vector3;
  faceRotation: Quaternion;
  /** Its place in the page. Never moved, so reading it does not depend on what the pointer does to the plate. */
  place: HTMLElement | null;
  /** The part of the page that moves with the plate. */
  face: HTMLElement | null;
  /** Its light in the two kinds of colour the shaders use. */
  accent: Vector3;
  css: Vector3;
  lift: Spring;
  shiftX: Spring;
  shiftY: Spring;
  turnX: Spring;
  turnY: Spring;
  press: Spring;
  niche: Spring;
  lit: number;
  dim: number;
  delay: number;
  moved: boolean;
}

const lookFrom = new Matrix4();
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(0, 0, -1);
const ORIGIN = new Vector3();

function createPlates(lights: PlateLights): { group: Group; plates: Plate[]; geometry: ExtrudeGeometry } {
  const group = new Group();
  const geometry = createPlateGeometry(HALF, HALF, 0.085, THICKNESS, 0.038, 12);
  const colour = new Color();
  const plates = PROJECT_KEYS.map((key): Plate => {
    const { accent } = STAGE_THEMES[key];
    const material = createPlateMaterial(accent, lights);
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    group.add(mesh);
    const normal = new Vector3(...FACE_NORMALS[key]);
    lookFrom.lookAt(normal, ORIGIN, Math.abs(normal.y) > 0.5 ? SIDE : UP);
    const { r, g, b } = colour.set(accent).convertLinearToSRGB();
    return {
      key,
      mesh,
      uniforms: material.uniforms as PlateUniforms,
      facePosition: normal.clone().multiplyScalar(FACE_OFFSET),
      faceRotation: new Quaternion().setFromRotationMatrix(lookFrom),
      place: null,
      face: null,
      accent: linear(accent),
      css: new Vector3(r, g, b),
      lift: new Spring(0, 13, 0.62),
      shiftX: new Spring(0, 15, 0.46),
      shiftY: new Spring(0, 15, 0.46),
      turnX: new Spring(0, 14, 0.42),
      turnY: new Spring(0, 14, 0.42),
      press: new Spring(0, 24, 0.5),
      niche: new Spring(0, 15, 0.78),
      lit: 0,
      dim: 1,
      delay: LEAVING.indexOf(key) * DELAY,
      moved: false,
    };
  });
  group.visible = false;
  return { group, plates, geometry };
}

const OPEN_SECONDS = 1.18;
const cubePosition = new Vector3();
const cubeRotation = new Quaternion();
const restPosition = new Vector3();
const restRotation = new Quaternion();
const startPosition = new Vector3();
const startRotation = new Quaternion();
const outward = new Vector3();
const onScreen = new Vector3();
const euler = new Euler();

/** Six faces of one cube. They open into the net that the page lays out, and every face is a link. */
function Plates({ room }: { room: RoomUniforms }) {
  const lights = useMemo(() => createPlateLights(), []);
  const { group, plates, geometry } = useMemo(() => createPlates(lights), [lights]);
  const camera = useThree((state) => state.camera);
  const compiled = useCompiled(group);
  /** 0 closed cube, 1 formation. */
  const open = useRef(0);
  const cubeScale = useRef(1);
  const reveal = useRef(0);
  /** Whether the metal stands in front of the chosen plate, and not beside the list further down. */
  const atPlate = useRef(true);

  useEffect(() => {
    let gone = false;
    for (const plate of plates) {
      plate.place = document.querySelector<HTMLElement>(`[data-cell="${plate.key}"] [data-plate-place]`);
      plate.face = document.querySelector<HTMLElement>(`[data-plate-face="${plate.key}"]`);
      const svg = plate.face?.querySelector('svg');
      if (!svg) continue;
      engraving(plate.key, svg)
        .then((mask) => {
          if (gone) return;
          plate.uniforms.uMask.value = mask;
          stageLoop.poke();
        })
        .catch(() => {});
    }

    const capture = (): boolean => {
      const { director } = stage;
      if (!director) return false;
      const { position, rotation, scale } = director.transform;
      cubePosition.copy(position);
      cubeRotation.setFromEuler(euler.set(rotation.x, rotation.y, rotation.z));
      cubeScale.current = scale;
      return true;
    };

    /* The page is already showing its drawn plates. Take over without the opening. */
    const joinLate = (): void => {
      open.current = 1;
      reveal.current = 1;
      group.visible = true;
      const { selected } = useOverview.getState();
      if (selected && stageState().phase !== 'departing') stage.emerge(selected);
    };

    const { phase, from } = useOverview.getState();
    if (phase === 'open') {
      if (from) {
        open.current = 0;
        reveal.current = 0;
        group.visible = true;
      } else joinLate();
    }

    /* Leaving for another section: the plates fall back into one body of metal. */
    const release = useStage.subscribe((state, previous) => {
      if (state.phase !== 'departing' || previous.phase === 'departing') return;
      if (isProjectKey(state.destination) || state.motion === 'reduced') return;
      /* From the list the metal travels on as it is. The cube would be out of sight. */
      if (useOverview.getState().phase !== 'open' || !atPlate.current) return;
      useOverview.setState({ phase: 'closing' });
      stage.director?.place('cube');
    });

    const unsubscribe = useOverview.subscribe((state, previous) => {
      if (state.phase === 'opening' && previous.phase === 'cube') capture();
      if (state.phase === 'open' && previous.phase === 'cube') joinLate();
    });
    stageLoop.poke(1200);
    return () => {
      gone = true;
      release();
      unsubscribe();
      stageLoop.hold('projects', false);
      for (const plate of plates) {
        plate.face?.style.removeProperty('transform');
        plate.mesh.material.dispose();
      }
      geometry.dispose();
    };
  }, [group, plates, geometry]);

  useStageFrame(({ dt, time, width, height, unitsPerPixel }) => {
    const { director } = stage;
    const calm = stageState().motion === 'reduced';
    const { phase, from, selected } = useOverview.getState();
    const travelling = stageState().phase !== 'idle';
    const halfView = (height * unitsPerPixel) / 2;

    /* The room reads the light of the chosen project from wherever the metal is at the moment. */
    room.uLine.value = lineAt(window.scrollY / height);
    const chosen = plates.find((plate) => plate.key === selected);
    if (chosen) room.uGlow.value.lerp(chosen.css, calm ? 1 : 1 - Math.exp(-7 * dt));
    if (!director || !compiled.current) return;
    const metal = director.transform;
    onScreen.copy(metal.position).project(camera);
    const showsForm = phase === 'open' && open.current >= 1;
    room.uForm.value.set(
      (onScreen.x * width) / height,
      onScreen.y,
      metal.scale / halfView,
      damp(room.uForm.value.w, showsForm ? 1 : 0.35, calm ? 60 : 5, dt),
    );

    if (phase === 'cube') {
      /* Wait until the metal has settled into a cube, then swap it for six separate plates. */
      const settled = !director.morphing && director.shape === 'cube' && director.travel < 0.03;
      if (!settled || stageState().phase === 'departing') return;
      useOverview.setState({ phase: 'opening' });
      director.setPresence(false, 'cut');
      group.visible = true;
      open.current = 0;
      reveal.current = 1;
      stageLoop.hold('projects', true);
      return;
    }

    if (phase === 'opening') {
      open.current = Math.min(1, open.current + dt / OPEN_SECONDS);
      if (open.current >= 1) {
        stageLoop.hold('projects', false);
        useOverview.setState({ phase: 'open' });
        if (selected && stageState().phase !== 'departing') stage.emerge(selected);
      }
    } else if (phase === 'open' && open.current < 1) {
      open.current = Math.min(1, open.current + dt / 0.72);
      reveal.current = Math.min(1, reveal.current + dt / 0.3);
      stageLoop.poke();
    } else if (phase === 'closing') {
      open.current = Math.max(0, open.current - dt / 0.3);
      const { position, rotation, scale } = metal;
      cubePosition.copy(position);
      cubeRotation.setFromEuler(euler.set(rotation.x, rotation.y, rotation.z));
      cubeScale.current = scale;
      group.visible = open.current > 0;
      stageLoop.poke();
    }
    /* On the way out the metal is already becoming something else, so the plates melt into it. */
    const melt = phase === 'closing' ? smoothstep(0, 0.42, open.current) : 1;

    const middle = width / 2;
    const swipe = width < 768 ? 1 : 0;
    const steers = !calm && pointer.fine && pointer.clientX >= 0;
    const rects = plates.map((plate) => plate.place?.getBoundingClientRect() ?? null);
    const originIndex = from ? plates.findIndex((plate) => plate.key === from) : -1;

    const stand = placeOf('projects-stand')?.getBoundingClientRect();
    const chosenRect = chosen ? rects[plates.indexOf(chosen)] : null;
    atPlate.current =
      !stand ||
      stand.width === 0 ||
      !chosenRect ||
      shareInView(chosenRect.top, chosenRect.height, height) >=
        shareInView(stand.top, stand.height, height) - 0.12;

    /* The visitor's light hangs in front of the plates. Without a pointer it rests at the upper left. */
    const torch = lights.uTorch.value;
    const swing = calm ? 0 : Math.sin(time * 0.35) * 0.5;
    const torchX = steers ? (pointer.clientX - middle) * unitsPerPixel : -0.9 + swing;
    const torchY = steers ? -(pointer.clientY - height / 2) * unitsPerPixel : 0.7;
    const near = calm ? 60 : 13;
    torch.set(
      damp(torch.x, torchX, near, dt),
      damp(torch.y, torchY, near, dt),
      0.95,
      damp(torch.w, steers ? 1.15 : 0.55, 6, dt),
    );

    plates.forEach((plate, index) => {
      const rect = rects[index];
      if (!rect) return;
      const { mesh, uniforms } = plate;
      const half = rect.width / 2;
      const centreX = rect.left + half;
      const centreY = rect.top + rect.height / 2;
      const isChosen = selected === plate.key && phase === 'open' && open.current > 0.9;
      const lift = plate.lift.step(isChosen ? 1 : 0, dt);
      plate.lit = damp(plate.lit, isChosen && !travelling ? 1 : 0, calm ? 60 : 11, dt);
      const niche = clamp(plate.niche.step(isChosen && atPlate.current ? 1 : 0, dt), 0, 1.04);

      /* Every plate turns its face towards the pointer and is drawn to it, the nearest one most. */
      const dx = (pointer.clientX - centreX) / half;
      const dy = (pointer.clientY - centreY) / half;
      const pull = steers ? pullOf(dx, dy) : ORIGIN;
      const over = steers && Math.abs(dx) < 1.1 && Math.abs(dy) < 1.1;
      const shiftX = plate.shiftX.step(pull.x * 0.115 * half, dt);
      const shiftY = plate.shiftY.step(pull.y * 0.115 * half, dt);
      const press = plate.press.step(over && pointer.down && !calm ? 1 : 0, dt);
      const x = (centreX + shiftX - middle) * unitsPerPixel;
      const y = -(centreY + shiftY - height / 2) * unitsPerPixel;
      const size = (half * unitsPerPixel) / HALF;

      const away = clamp((centreX - middle) / width, -1.2, 1.2);
      /* Leaving through the upper edge, the formation leans back. */
      const passing = calm ? 0 : clamp((centreY - height / 2) / height, -1.2, 0.5) * 0.24;
      const turnX = plate.turnX.step(pull.y * 0.36, dt);
      const turnY = plate.turnY.step(pull.x * 0.36, dt);
      const steady = 1 - 0.45 * lift;
      restRotation.setFromEuler(
        euler.set(turnX * steady + passing, turnY * steady - away * (0.95 * swipe + 0.12 * (1 - swipe)), 0),
      );

      /*
       * The chosen plate stands in front of the others, with just enough room for the form that floats before it.
       * Moving in depth must not move it on screen, where its name is waiting, so perspective is taken out again.
       */
      const depth =
        -(lerp(1.12, 0.64, lift) + press * 0.16) * size * (phase === 'open' ? 1 : open.current) -
        Math.abs(away) * 1.4 * swipe;
      const lens = (CAMERA.distance - depth) / CAMERA.distance;
      restPosition.set(
        camera.position.x + (x - camera.position.x) * lens,
        camera.position.y + (y - camera.position.y) * lens,
        depth,
      );
      const grown = lerp(0.955, 1.065, lift) * (1 - 0.045 * press);
      const restScale = size * grown * lerp(lens, 1, swipe * Math.abs(away));

      let amount: number;
      const origin = phase === 'open' ? rects[originIndex] : undefined;
      if (origin) {
        /* Coming back from a project: the others slide out from behind the one that was open. */
        amount = index === originIndex ? 1 : easeOutCubic(clamp(open.current * 1.35 - plate.delay));
        startPosition.set(
          (origin.left + origin.width / 2 - middle) * unitsPerPixel,
          -(origin.top + origin.height / 2 - height / 2) * unitsPerPixel,
          -1.3 * size,
        );
        mesh.position.lerpVectors(startPosition, restPosition, amount);
        mesh.quaternion.copy(restRotation);
        mesh.scale.setScalar(restScale * lerp(0.86, 1, amount));
      } else {
        const progress = clamp(open.current * (1 + 5 * DELAY) - plate.delay);
        /* First a clean separation along each face normal, then the flight to the page. */
        const apart = smoothstep(0, 0.34, progress);
        amount = easeInOutCubic(clamp((progress - 0.16) / 0.84));
        outward.copy(plate.facePosition).multiplyScalar(1 + apart * 0.62);
        startPosition
          .copy(outward)
          .multiplyScalar(cubeScale.current)
          .applyQuaternion(cubeRotation)
          .add(cubePosition);
        startRotation.copy(cubeRotation).multiply(plate.faceRotation);
        mesh.position.lerpVectors(startPosition, restPosition, amount);
        mesh.position.z += Math.sin(amount * Math.PI) * 0.9;
        mesh.quaternion.slerpQuaternions(startRotation, restRotation, amount);
        mesh.scale.setScalar(Math.max(lerp(cubeScale.current, restScale, amount) * melt, 0.0001));
      }

      /* What belongs to the plate in the page goes with it: the form of the metal, and the place that can be clicked. */
      if (plate.face) {
        const moves = isChosen && Math.abs(shiftX) + Math.abs(shiftY) > 0.05;
        if (moves)
          plate.face.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0)`;
        else if (plate.moved) plate.face.style.removeProperty('transform');
        plate.moved = moves;
      }

      const arrived = phase === 'open' && !origin ? 1 : amount;
      uniforms.uMark.value = uniforms.uMask.value
        ? smoothstep(0.35, 0.95, arrived) * clamp(1 - niche * 1.6)
        : 0;
      uniforms.uNiche.value = niche;
      uniforms.uLit.value = lerp(travelling ? 0 : 0.2, 1, plate.lit);
      plate.dim = damp(plate.dim, phase === 'open' && !isChosen ? 0.8 : 1, calm ? 60 : 8, dt);
      uniforms.uDim.value = reveal.current * plate.dim;

      onScreen.copy(mesh.position).project(camera);
      room.uPlate.value[index]!.set(
        (onScreen.x * width) / height,
        onScreen.y,
        ((HALF * mesh.scale.x) / halfView) * (CAMERA.distance / (camera.position.z - mesh.position.z)),
        smoothstep(0.55, 1, arrived) * reveal.current * melt,
      );
      const { css } = plate;
      room.uHalo.value[index]!.set(css.x, css.y, css.z, plate.lit);
    });

    /* The chosen plate lights the ones next to it. */
    if (chosen) {
      lights.uBeaconTint.value.lerp(chosen.accent, calm ? 1 : 1 - Math.exp(-9 * dt));
      for (const plate of plates) {
        const { x, y, z } = chosen.mesh.position;
        const scale = chosen.mesh.scale.x;
        plate.uniforms.uBeacon.value.set(x, y, z + 0.75 * scale, (1 - plate.lit) * chosen.lit * 1.15);
      }
    }
  });

  return <primitive object={group} />;
}

export default function ProjectsScene() {
  const room = useMemo(() => createRoomUniforms(), []);
  return (
    <>
      {/* First the plates, so that the room is painted with where they are in this frame. */}
      <Plates room={room} />
      <Backdrop name="projects" fragment={ROOM} uniforms={room} scale={0.5} />
    </>
  );
}
