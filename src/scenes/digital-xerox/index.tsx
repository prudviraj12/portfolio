'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Group, type Texture, type Vector2 } from 'three';
import {
  machine,
  OPENING,
  setMachine,
  sheetsShown,
  type Art,
} from '@/features/projects/digital-xerox/machine';
import { buildTrack, columnsOf, Run, sample } from '@/features/projects/digital-xerox/run';
import { clamp, damp, easeInOutCubic, lerp, progressBetween, smoothstep } from '@/lib/math';
import { Backdrop } from '@/stage/Backdrop';
import {
  getProgress,
  placeOf,
  pointer,
  readRect,
  stageLoop,
  useCompiled,
  useStageFrame,
} from '@/stage/hooks';
import type { AnchorRect } from '@/stage/runtime/anchors';
import { stageState } from '@/stage/store';
import { ArtBox, drawCover } from './art';
import { airAt, BLUEPRINT, blueprintUniforms } from './blueprint';
import { createPress, createStream, trackTexture } from './press';
import { createHero, createLamp, createLoose, createSeams } from './sheets';

/** The camera stands this far in front of the plane of the page. */
const EYE = 8;
/** Seconds that the light needs to cross the glass. */
const SCAN_TIME = 0.72;
const SEAMS = ['xerox-seam-desk', 'xerox-seam-proof'] as const;
/** Most pages that fly past in the part about counting them. */
const MOST_PAGES = 12;

interface Loose {
  /** Place of the page it belongs to, and its distance from there in window widths and heights. */
  by: string;
  x: number;
  y: number;
  /** Towards the visitor. Also decides how fast it passes. */
  z: number;
  /** Height in window heights. */
  size: number;
  turn: readonly [number, number, number];
  bend: number;
  /** How much air lies in front of it. 1 is only an outline in the blue. */
  air: number;
  /** 0 carries the picture from the desk, 1 lines of text. */
  kind: 0 | 1;
}
/* Pale sheets only where no text can pass in front of them. The others keep the colour of the room. */
const LOOSE: readonly Loose[] = [
  {
    by: 'xerox-order',
    x: 0.3,
    y: -0.3,
    z: -3.2,
    size: 0.34,
    turn: [0.5, 0.7, 0.4],
    bend: 1.1,
    air: 0.88,
    kind: 1,
  },
  {
    by: 'xerox-order',
    x: -0.42,
    y: 0.12,
    z: -4.4,
    size: 0.36,
    turn: [-0.5, -0.6, -0.3],
    bend: -1.2,
    air: 0.92,
    kind: 1,
  },
  {
    by: 'xerox-order',
    x: 0.02,
    y: 0.66,
    z: -2.4,
    size: 0.4,
    turn: [0.9, 0.4, -0.7],
    bend: 1.3,
    air: 0.84,
    kind: 1,
  },
  {
    by: 'xerox-seam-desk',
    x: 0.09,
    y: -0.2,
    z: 0.9,
    size: 0.3,
    turn: [-0.7, 0.5, 0.42],
    bend: 1.0,
    air: 0,
    kind: 1,
  },
  {
    by: 'xerox-seam-desk',
    x: 0.47,
    y: 0.2,
    z: -1.6,
    size: 0.34,
    turn: [0.6, -0.8, 0.3],
    bend: -1.0,
    air: 0.72,
    kind: 1,
  },
  {
    by: 'xerox-press',
    x: 0.1,
    y: 0.6,
    z: -3.4,
    size: 0.42,
    turn: [0.7, 0.3, 0.9],
    bend: 1.2,
    air: 0.86,
    kind: 1,
  },
  {
    by: 'xerox-seam-proof',
    x: 0.41,
    y: -0.24,
    z: 0.7,
    size: 0.3,
    turn: [0.6, -0.5, -0.4],
    bend: 0.9,
    air: 0.78,
    kind: 1,
  },
  {
    by: 'xerox-seam-proof',
    x: -0.4,
    y: -0.1,
    z: -2.2,
    size: 0.36,
    turn: [-0.6, 0.7, 0.5],
    bend: -1.1,
    air: 0.8,
    kind: 1,
  },
  {
    by: 'xerox-wheel',
    x: -0.02,
    y: -0.12,
    z: 1.1,
    size: 0.2,
    turn: [0.8, 0.5, -0.6],
    bend: 1.0,
    air: 0,
    kind: 0,
  },
  {
    by: 'xerox-wheel',
    x: -0.3,
    y: 0.5,
    z: -2.8,
    size: 0.36,
    turn: [0.4, -0.7, 0.3],
    bend: 1.1,
    air: 0.82,
    kind: 1,
  },
];

/** A gentle wave for the pages that are counted. */
const wave = sample((x) => 0.42 * Math.sin(x * 1.05 + 0.4) + 0.05 * x * x, -5.4, 5.4, 144);

function build() {
  const cover = drawCover();
  const hero = createHero(cover.texture);
  const lamp = createLamp();
  const loose = createLoose(LOOSE.length);
  const seams = createSeams(SEAMS.length);
  const press = createPress();
  const pages = createStream(MOST_PAGES);
  const pagesGroup = new Group();
  pagesGroup.add(pages.mesh);
  const u = pages.mesh.material.uniforms;
  u.uTrack!.value = trackTexture({ points: wave.points, count: 144 });
  (u.uWay!.value as Vector2).set(144, wave.step);
  (u.uPaper!.value as Vector2).set(0.92, 1.3);
  u.uBlank!.value = 0;
  u.uLamp!.value = wave.length / 2;
  const root = new Group();
  root.add(hero, lamp, loose.mesh, seams.mesh, press.group, pagesGroup);
  return {
    root,
    cover,
    hero,
    lamp,
    loose,
    seams,
    press,
    pages,
    pagesGroup,
    dispose() {
      cover.texture.dispose();
      (u.uTrack!.value as Texture).dispose();
      press.dispose();
      for (const mesh of [hero, lamp, loose.mesh, seams.mesh, pages.mesh]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

/** The inside of a print shop. One sheet goes all the way through it, and it carries what the visitor chose. */
export default function XeroxScene() {
  const gl = useThree((state) => state.gl);
  const uniforms = useMemo(() => blueprintUniforms(), []);
  const world = useMemo(() => build(), []);
  const compiled = useCompiled(world.root);
  const [art, setArt] = useState<ArtBox | null>(null);
  /* What the scene remembers between two frames. */
  const state = useRef({
    run: null as Run | null,
    half: 0,
    art: null as Art | null,
    status: null as typeof machine.status,
    scan: 1,
    near: 0,
    power: 0,
    here: 0,
  });

  useEffect(() => {
    const box = new ArtBox(gl);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the pictures belong to this visit and not to the render
    setArt(box);
    void document.fonts.ready.then(() => {
      world.cover.repaint();
      return box.load(machine.art);
    });
    return () => box.dispose();
  }, [gl, world]);
  useEffect(
    () => () => {
      setMachine({ covering: false });
      world.dispose();
    },
    [world],
  );

  useStageFrame(({ time, dt, width, height, unitsPerPixel: unit }) => {
    const { root, hero, lamp, loose, seams, press, pages, pagesGroup } = world;
    const memory = state.current;
    const { motion, phase, preview } = stageState();
    const calm = motion === 'reduced';
    const ready = compiled.current && art !== null;
    root.visible = ready && phase !== 'departing';

    /* 1. The room. It gets darker inside the machine and opens again at the end. */
    const opening = calm ? 0 : getProgress(OPENING.name);
    const flight = calm ? 1 : getProgress('xerox-flight');
    let deep = 0.66 * smoothstep(0.1, 0.9, getProgress('xerox-flight'));
    deep = lerp(deep, 0.92, smoothstep(0.1, 0.5, getProgress('xerox-press')));
    deep = lerp(deep, 0.42, smoothstep(0.1, 0.9, getProgress('xerox-built')));
    deep = lerp(deep, 0.74, smoothstep(0.1, 0.9, getProgress('xerox-learned')));
    deep = lerp(deep, 0, smoothstep(0.1, 0.9, getProgress('xerox-last')));
    uniforms.uDeep.value = deep;
    const toP = (rect: Pick<AnchorRect, 'x' | 'y'>): [number, number] => [
      (rect.x - width / 2) / (height / 2),
      (height / 2 - rect.y) / (height / 2),
    ];
    const travelled = window.scrollY / height;
    const swing = travelled * 0.42;
    const tone = uniforms.uTone.value;
    const [tx, ty] = [(0.62 * height) / width, -0.75];
    tone.set(
      tx * Math.cos(swing) - ty * Math.sin(swing),
      tx * Math.sin(swing) + ty * Math.cos(swing),
      -0.265 + 0.36 * smoothstep(0.02, 0.4, opening || flight),
      1,
    );

    /** World position of a place in the window, at some distance from the page. */
    const x3 = (px: number, z: number): number => ((px - width / 2) * unit * (EYE - z)) / EYE;
    const y3 = (py: number, z: number): number => ((height / 2 - py) * unit * (EYE - z)) / EYE;

    /* 2. The visitor's sheet. */
    const from = placeOf('xerox-order');
    const to = placeOf('xerox-glass');
    const reveal = calm ? 1.01 : progressBetween(opening, OPENING.scan[0], OPENING.scan[1]) * 1.01;
    const scanning = reveal > 0 && reveal < 1;
    const heroUniforms = hero.material.uniforms;
    const now = art?.get(machine.art) ?? null;
    if (now && memory.art !== machine.art) {
      heroUniforms.uBefore!.value = memory.art ? heroUniforms.uNow!.value : now;
      heroUniforms.uNow!.value = now;
      memory.scan = memory.art && !calm ? 0 : 1;
      memory.art = machine.art;
    }
    if (memory.status !== machine.status) {
      /* The press reads the original once more before it starts. */
      if (memory.status === null && machine.status === 'pending' && now && !calm) {
        heroUniforms.uBefore!.value = now;
        memory.scan = 0;
      }
      memory.status = machine.status;
    }
    let cast = 0;
    let light = 0;
    if (root.visible && from && to && memory.art) {
      const a = readRect(from);
      const b = readRect(to);
      hero.visible = reveal > 0 && b.y + b.height > -0.1 * height && (flight > 0 || a.width > 0);
      if (hero.visible) {
        const t = flight;
        const e = 0.5 - 0.5 * Math.cos(Math.PI * t);
        const air = Math.sin(Math.PI * t);
        const free = calm ? 0 : smoothstep(OPENING.scan[1], 1, opening) * (1 - smoothstep(0.7, 1, t));
        const flip = easeInOutCubic(progressBetween(t, 0.02, 0.56));
        const sheetWidth = (calm ? b.width : lerp(a.width, b.width, e)) * unit;
        const sheetHeight = (calm ? b.height : lerp(a.height, b.height, e)) * unit;
        const px = calm ? b.x : lerp(a.x, b.x, e);
        const py = calm ? b.y : lerp(a.y, b.y, e);
        const z = 0.06 * sheetHeight + 0.12 * free + 0.62 * air;
        /* On the glass it answers to the pointer: it leans, and its corner comes up. */
        const over =
          !calm && pointer.fine && pointer.clientX >= 0
            ? Math.max(
                0,
                1 - Math.hypot((pointer.clientX - b.x) / b.width, (pointer.clientY - b.y) / b.height),
              )
            : 0;
        memory.near = damp(memory.near, over * smoothstep(0.8, 1, t), 8, dt);
        const lean = calm ? 0 : smoothstep(0.8, 1, t) * 0.09;
        const sign = flip > 0.5 ? -1 : 1;
        hero.position.set(x3(px, z), y3(py, z), z);
        hero.rotation.set(
          -0.1 * free + 0.34 * air - lean * pointer.y,
          Math.PI * flip + lean * pointer.x + 0.12 * free,
          -0.16 * air + 0.03 * free,
        );
        (heroUniforms.uSize!.value as Vector2).set(sheetWidth, sheetHeight);
        (heroUniforms.uBend!.value as Vector2).set(
          sign * (0.3 * free + 1.0 * air + 0.05),
          sign * (0.1 * free - 0.5 * air + 0.04),
        );
        heroUniforms.uCorner!.value = sign * (0.7 * air + 0.3 * smoothstep(0.7, 1, t) + 0.7 * memory.near);
        heroUniforms.uReveal!.value = reveal;

        /* Between the opening and the desk it is pulled over a roller. */
        const seam = placeOf(SEAMS[0]);
        const roll = heroUniforms.uRoll!.value as { set: (x: number, y: number, z: number) => void };
        if (seam && !calm) {
          const rect = readRect(seam);
          roll.set(
            y3(rect.y, 0.2),
            rect.height * unit * 0.95,
            rect.height * unit * 0.62 * smoothstep(0.08, 0.3, t),
          );
        } else roll.set(0, 1, 0);

        if (memory.scan < 1) {
          memory.scan = Math.min(1, memory.scan + dt / SCAN_TIME);
          stageLoop.poke(120);
        }
        const scan = easeInOutCubic(memory.scan);
        heroUniforms.uScan!.value = memory.scan >= 1 ? 2 : scan;
        const line = scanning ? reveal : memory.scan < 1 ? scan : -1;
        light = line >= 0 ? Math.min(1, 14 * Math.min(line, 1.02 - line)) : 0;
        heroUniforms.uLamp!.value = light;
        lamp.visible = light > 0.01;
        if (lamp.visible) {
          const thick = 0.5 * sheetHeight;
          const y = (0.5 - line) * sheetHeight;
          lamp.position.set(hero.position.x, hero.position.y + y, z + 0.03);
          lamp.scale.set(sheetWidth * 1.42, thick, 1);
          lamp.material.uniforms.uAmount!.value = light;
          lamp.material.uniforms.uThin!.value = (5 * unit) / (thick / 2);
          uniforms.uGlow.value.set(...toP({ x: px, y: py - y / unit }), 0.95, light * 0.34);
        }
        cast = Math.min(1, reveal) * lerp(0.5, 0.42, air);
        uniforms.uCast.value.set(
          ...toP({ x: px + 10 + 40 * z, y: py + 16 + 60 * z }),
          (sheetWidth / unit / height) * Math.max(0.25, Math.abs(Math.cos(hero.rotation.y))),
          (sheetHeight / unit / height) * Math.min(1, reveal),
        );
        if (reveal < 1) uniforms.uCast.value.y += (sheetHeight / unit / height) * (1 - reveal);
        uniforms.uCastTurn.value.x = hero.rotation.z;
      }
    } else hero.visible = false;
    if (!hero.visible) lamp.visible = false;
    if (light < 0.01) uniforms.uGlow.value.w = 0;
    uniforms.uCastTurn.value.y = cast;
    const covering = hero.visible && reveal >= 1;
    if (covering !== machine.covering) machine.covering = covering;
    if (!root.visible) return;

    /* 3. The press. */
    const bed = placeOf('xerox-press');
    const bedRect = bed && readRect(bed);
    const seen = bedRect && bedRect.y + bedRect.height > 0 && bedRect.y - bedRect.height < height;
    press.group.visible = Boolean(seen);
    if (bedRect && seen) {
      const real = bedRect.width / bedRect.height;
      const half = Math.max(2.7, real);
      if (Math.abs(half - memory.half) > 0.01 || !memory.run) {
        memory.half = half;
        const track = buildTrack(half);
        if (memory.run) memory.run.track = track;
        else memory.run = new Run(track);
        press.fit(track, columnsOf(half));
      }
      const { run } = memory;
      press.stand(
        x3(bedRect.x, 0),
        y3(bedRect.y, 0),
        -0.6,
        (bedRect.height / 2) * unit * Math.min(1, real / half) * 1.06,
      );
      const count = sheetsShown(machine.total);
      const moving = run.step(dt, {
        status: machine.status,
        sheets: count,
        scroll: getProgress('xerox-press'),
        calm,
      });
      if (moving) stageLoop.poke(160);
      const each = lerp(0.014, 0.036, clamp(Math.log(machine.total) / 7));
      for (let i = 0; i < count; i++)
        press.stream.sheets.setXYZW(
          i,
          run.shown(i) + ((i * 37) % 7) * 0.006,
          0.004 + run.lift(i, count) * each,
          0.018 + 0.02 * Math.sin(i * 2.4 + 1),
          1,
        );
      for (let i = count; i < sheetsShown(99); i++) press.stream.sheets.setW(i, 0);
      press.stream.sheets.needsUpdate = true;
      press.pulled.value = run.pulled;
      memory.power = damp(
        memory.power,
        machine.status === 'printing' ? 1 : machine.status === null ? 0.72 : 0.3,
        6,
        dt,
      );
      press.power.value = memory.power;
      press.stream.mesh.material.uniforms.uArt!.value = now ?? heroUniforms.uNow!.value;
      uniforms.uPress.value.set(...toP(bedRect), bedRect.width / height, bedRect.height / height);
    } else uniforms.uPress.value.set(0, -9, 1, 1);

    /* 4. The pages that the server counts: as many as the chosen document has. */
    const gate = placeOf('xerox-count');
    const gateRect = gate && readRect(gate);
    const passing = gateRect && gateRect.y + gateRect.height > 0 && gateRect.y - gateRect.height < height;
    pagesGroup.visible = Boolean(passing);
    if (gateRect && passing) {
      const p = calm ? 0.5 : getProgress('xerox-count');
      const scale = (Math.min(gateRect.width, gateRect.height * 1.15) / 2) * unit * 0.62;
      pagesGroup.position.set(x3(gateRect.x + gateRect.width * 0.12, -0.4), y3(gateRect.y, -0.4), -0.4);
      pagesGroup.scale.setScalar(scale);
      pagesGroup.rotation.set(0.8, -0.3, 1.08);
      const u = pages.mesh.material.uniforms;
      u.uArt!.value = now ?? heroUniforms.uNow!.value;
      u.uPower!.value = 0.9;
      const count = Math.min(machine.pages, MOST_PAGES);
      for (let i = 0; i < MOST_PAGES; i++)
        pages.sheets.setXYZW(
          i,
          wave.length / 2 + (p - 0.5) * 6.4 + ((count - 1) / 2 - i) * 1.0,
          0,
          0.05,
          i < count ? 1 : 0,
        );
      pages.sheets.needsUpdate = true;
    }

    /* 5. Rollers between two parts of the page. */
    let any = false;
    SEAMS.forEach((id, i) => {
      const place = placeOf(id);
      const rect = place && readRect(place);
      const shown = rect && rect.y + rect.height > -20 && rect.y - rect.height < height + 20;
      if (!rect || !shown) return seams.box.setZ(i, 0);
      any = true;
      const radius = rect.height / 2;
      const z = -radius * unit;
      seams.box.setXYZW(i, y3(rect.y, z), z, (radius * unit * (EYE - z)) / EYE, x3(width, z) * 1.04);
      seams.kind.setXYZW(
        i,
        radius,
        i,
        (rect.x - rect.width / 2 - width / 2) / radius,
        (rect.x + rect.width / 2 - width / 2) / radius,
      );
      seams.mesh.material.uniforms.uLight!.value =
        ((calm || !pointer.fine ? -0.35 : pointer.x * 0.6 - 0.1) * width) / 2 / radius;
    });
    seams.mesh.visible = any;
    if (any) {
      seams.box.needsUpdate = true;
      seams.kind.needsUpdate = true;
      seams.mesh.material.uniforms.uTurn!.value = window.scrollY;
      airAt(deep, seams.mesh.material.uniforms.uAir!.value);
    }

    /* 6. Loose sheets at different distances. They come in from outside when the page opens. */
    memory.here = calm ? 1 : damp(memory.here, preview ? 0.4 : 1, 2.6, dt);
    const small = Math.min(1, width / height / 1.1);
    let last = '';
    let anchor: AnchorRect | null = null;
    LOOSE.forEach((sheet, i) => {
      if (sheet.by !== last) {
        last = sheet.by;
        const place = placeOf(sheet.by);
        anchor = place ? readRect(place) : null;
      }
      const middle = anchor && anchor.height > 0 ? anchor.y : null;
      const py =
        middle === null
          ? -9999
          : height / 2 +
            (middle + sheet.y * height - height / 2) * (1 + sheet.z * 0.13) +
            (1 - memory.here) * height * 0.5;
      const size = sheet.size * height * lerp(0.66, 1, small);
      if (py < -size || py > height + size) return loose.place.setW(i, 0);
      const px = width * (0.5 + sheet.x);
      const way = (py / height - 0.5) * (i % 2 ? -1 : 1);
      const breath = calm ? 0 : 0.05;
      loose.place.setXYZW(
        i,
        x3(px, sheet.z),
        y3(py + 6 * Math.sin(time * 0.6 + i * 2) * breath * 20, sheet.z),
        sheet.z,
        (size * unit * (EYE - sheet.z)) / EYE,
      );
      loose.turn.setXYZW(
        i,
        sheet.turn[0] + way * 0.9 + breath * Math.sin(time * 0.5 + i),
        sheet.turn[1] + way * 0.5 + breath * Math.sin(time * 0.41 + i * 1.7),
        sheet.turn[2] + way * 0.35,
        sheet.bend * (1 + 0.3 * way),
      );
      /* In one column text can be anywhere, so there no sheet stays pale. */
      loose.look.setXYZW(i, width < 768 ? Math.max(0.78, sheet.air) : sheet.air, sheet.kind, 0.25 * way, 0.4);
    });
    for (const attribute of [loose.place, loose.turn, loose.look]) attribute.needsUpdate = true;
    loose.mesh.material.uniforms.uArt!.value = now ?? heroUniforms.uNow!.value;
    airAt(deep, loose.mesh.material.uniforms.uAir!.value);
  });

  return (
    <>
      <Backdrop name="xerox-blueprint" fragment={BLUEPRINT} uniforms={uniforms} />
      <primitive object={world.root} dispose={null} />
    </>
  );
}
