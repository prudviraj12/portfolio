'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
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
import { isProjectKey, useOverview } from '@/features/projects/overview/overviewStore';
import { createPlateGeometry } from '@/stage/geometry/plate';
import { pointer, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { createChromeMaterial } from '@/stage/materials/chrome';
import { CAMERA } from '@/stage/runtime/frame';
import { stageState, useStage } from '@/stage/store';
import { engraving } from '@/stage/textures/signedMask';
import { PROJECT_KEYS, STAGE_THEMES, type ProjectKey } from '@/stage/themes';

/** Same proportions as the faces of the cube the metal forms, so the two can trade places. */
const HALF = 0.56;
const FACE_OFFSET = 0.63;
const THICKNESS = 0.15;

/** Outward direction of each face: the middle of the net faces the visitor. */
const FACE_NORMALS: Record<ProjectKey, readonly [number, number, number]> = {
  'opd-triage': [0, 1, 0],
  'gallery-organizer': [0, 0, -1],
  'freelens-ai': [-1, 0, 0],
  ledgerly: [0, 0, 1],
  'coaltrack-ai': [1, 0, 0],
  'digital-xerox': [0, -1, 0],
};

interface Plate {
  key: ProjectKey;
  mesh: Mesh<ExtrudeGeometry, ShaderMaterial>;
  facePosition: Vector3;
  faceRotation: Quaternion;
  element: HTMLElement | null;
  lift: Spring;
  chosen: number;
  delay: number;
}

const lookFrom = new Matrix4();
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(0, 0, -1);
const ORIGIN = new Vector3();

function createPlates(): { group: Group; plates: Plate[]; geometry: ExtrudeGeometry } {
  const group = new Group();
  const geometry = createPlateGeometry(HALF, HALF, 0.085, THICKNESS, 0.038, 12);
  const order = [
    'ledgerly',
    'freelens-ai',
    'coaltrack-ai',
    'digital-xerox',
    'opd-triage',
    'gallery-organizer',
  ];
  const plates = PROJECT_KEYS.map((key): Plate => {
    const theme = STAGE_THEMES[key];
    const material = createChromeMaterial({
      tint: '#E9EAEE',
      rough: 0.05,
      brushed: 0.3,
      dome: 0.34,
      glow: theme.accent,
    });
    material.uniforms.uMaskScale!.value.set(0.78 / HALF / 1.12, 0.78 / HALF / 1.12);
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    group.add(mesh);
    const normal = new Vector3(...FACE_NORMALS[key]);
    lookFrom.lookAt(normal, ORIGIN, Math.abs(normal.y) > 0.5 ? SIDE : UP);
    return {
      key,
      mesh,
      facePosition: normal.clone().multiplyScalar(FACE_OFFSET),
      faceRotation: new Quaternion().setFromRotationMatrix(lookFrom),
      element: null,
      lift: new Spring(0, 13, 0.72),
      chosen: 0,
      delay: order.indexOf(key) * 0.062,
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
const euler = new Euler();

/** Six faces of one cube. They open into the net that the page lays out, and every face is a link. */
export default function ProjectsScene() {
  const { group, plates, geometry } = useMemo(() => createPlates(), []);
  const camera = useThree((state) => state.camera);
  const compiled = useCompiled(group);
  /** 0 closed cube, 1 formation. */
  const open = useRef(0);
  const cubeScale = useRef(1);
  const reveal = useRef(0);

  useEffect(() => {
    let gone = false;
    for (const plate of plates) {
      plate.element = document.querySelector<HTMLElement>(`[data-plate-face="${plate.key}"]`);
      const svg = plate.element?.querySelector('svg');
      if (!svg) continue;
      engraving(plate.key, svg)
        .then((mask) => {
          if (gone) return;
          plate.mesh.material.uniforms.uMask!.value = mask;
          plate.mesh.material.uniforms.uMaskAmount!.value = 1;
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
      if (useOverview.getState().phase !== 'open') return;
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
      for (const plate of plates) plate.mesh.material.dispose();
      geometry.dispose();
    };
  }, [group, plates, geometry]);

  useStageFrame(({ dt, width, height, unitsPerPixel }) => {
    const { director } = stage;
    if (!director || !compiled.current) return;
    const state = useOverview.getState();
    const { phase, from, selected } = state;
    const travelling = stageState().phase !== 'idle';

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
      const { position, rotation, scale } = director.transform;
      cubePosition.copy(position);
      cubeRotation.setFromEuler(euler.set(rotation.x, rotation.y, rotation.z));
      cubeScale.current = scale;
      group.visible = open.current > 0;
      stageLoop.poke();
    }
    /* On the way out the metal is already becoming something else, so the plates melt into it. */
    const melt = phase === 'closing' ? smoothstep(0, 0.42, open.current) : 1;

    const calm = stageState().motion === 'reduced';
    const origin = from ? plates.find((plate) => plate.key === from) : null;
    const middle = width / 2;

    for (const plate of plates) {
      const element = plate.element;
      if (!element) continue;
      const rect = element.getBoundingClientRect();
      const x = (rect.left + rect.width / 2 - middle) * unitsPerPixel;
      const y = -(rect.top + rect.height / 2 - height / 2) * unitsPerPixel;
      const size = ((rect.width / 2) * unitsPerPixel) / HALF;
      const isChosen = selected === plate.key && phase === 'open' && open.current > 0.9;
      plate.chosen = damp(plate.chosen, isChosen ? 1 : 0, calm ? 60 : 9, dt);
      const lift = plate.lift.step(isChosen ? 1 : 0, dt);

      /* Rest: facing the visitor, leaning a little with the pointer and with its place on a swipe track. */
      const away = clamp((rect.left + rect.width / 2 - middle) / width, -1.2, 1.2);
      const swipe = width < 768 ? 1 : 0;
      const leanX = calm ? 0 : pointer.y * -0.1 + y * 0.018;
      const leanY = calm ? 0 : pointer.x * 0.16 - x * 0.034;
      restRotation.setFromEuler(
        euler.set(
          leanX * (1 - 0.4 * plate.chosen),
          leanY * (1 - 0.4 * plate.chosen) - away * 0.95 * swipe,
          0,
        ),
      );
      /*
       * The chosen plate steps back to make room for the form that rises out of it. Moving in depth must not
       * move it on screen, where its name is waiting, so perspective is taken out again.
       */
      const depth = -0.62 * size * lift - Math.abs(away) * 1.4 * swipe;
      const lens = (CAMERA.distance - depth) / CAMERA.distance;
      restPosition.set(
        camera.position.x + (x - camera.position.x) * lens,
        camera.position.y + (y - camera.position.y) * lens,
        depth,
      );
      const restScale = size * (1 + 0.03 * lift) * lerp(lens, 1, swipe * Math.abs(away));

      let amount: number;
      if (phase === 'open' && origin) {
        /* Coming back from a project: the others slide out from behind the one that was open. */
        amount = plate === origin ? 1 : easeOutCubic(clamp(open.current * 1.35 - plate.delay));
        const o = origin.element?.getBoundingClientRect();
        if (o) {
          startPosition.set(
            (o.left + o.width / 2 - middle) * unitsPerPixel,
            -(o.top + o.height / 2 - height / 2) * unitsPerPixel,
            -0.9 * size,
          );
        }
        startRotation.copy(restRotation);
        plate.mesh.position.lerpVectors(startPosition, restPosition, amount);
        plate.mesh.quaternion.copy(restRotation);
        plate.mesh.scale.setScalar(restScale * lerp(0.86, 1, amount));
      } else {
        const progress = clamp(open.current * (1 + 5 * 0.062) - plate.delay);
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
        plate.mesh.position.lerpVectors(startPosition, restPosition, amount);
        plate.mesh.position.z += Math.sin(amount * Math.PI) * 0.9;
        plate.mesh.quaternion.slerpQuaternions(startRotation, restRotation, amount);
        plate.mesh.scale.setScalar(Math.max(lerp(cubeScale.current, restScale, amount) * melt, 0.0001));
      }

      const uniforms = plate.mesh.material.uniforms;
      uniforms.uShade!.value = plate.chosen;
      uniforms.uMaskAmount!.value = uniforms.uMask!.value
        ? smoothstep(0.35, 0.95, phase === 'open' ? 1 : amount) * (1 - plate.chosen)
        : 0;
      uniforms.uGlowAmount!.value = damp(uniforms.uGlowAmount!.value, travelling ? 0 : 0.28, 6, dt);
      uniforms.uDim!.value = reveal.current * lerp(1, 0.92, plate.chosen);
    }
  });

  return <primitive object={group} />;
}
