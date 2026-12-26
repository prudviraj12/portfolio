'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Group, type Mesh, type ShaderMaterial } from 'three';
import { PULSE_SECONDS, signals } from '@/features/projects/opd-triage/signals';
import { URGENT, WAITING } from '@/features/projects/opd-triage/simulation';
import { Backdrop } from '@/stage/Backdrop';
import { clamp, damp, lerp, progressBetween, smoothstep } from '@/lib/math';
import { getProgress, placeOf, pointer, readRect, stage, useCompiled, useStageFrame } from '@/stage/hooks';
import { heartbeat } from '@/stage/metal/MetalDirector';
import { stageState } from '@/stage/store';
import { BEAD, Beads } from './beads';
import { createHallUniforms, HALL_GLSL, type HallUniforms } from './hall';
import { Line } from './line';
import { BPM, createMonitor } from './monitor';

type Colour = [number, number, number];
const BLUE: Colour = [0.09, 0.33, 0.96];
const RED: Colour = [0.86, 0.09, 0.15];
const INK: Colour = [0.055, 0.095, 0.18];
/** The colours of the beating light: a heart, a calm visit, the monitors of the evaluation. */
const BLOOD: Colour = [1, 0.13, 0.16];
const MONITOR: Colour = [0.24, 0.45, 1];

/** Metres walked per window height of scrolling. */
const STRIDE = 1.25;
/** Speed of the light of one beat along the walls, metres per second. */
const REACH = 6.5;

/** A way of looking down the hall: vanishing point, height of the eye, focal length. */
type View = [x: number, y: number, eye: number, focal: number];
const mix = (from: View, to: View, amount: number): View =>
  from.map((value, i) => lerp(value, to[i]!, amount)) as View;

function createScene() {
  const hall = createHallUniforms();
  const monitor = createMonitor();
  const route = new Line('route', 4, BLUE, [0.42, 0.6, 1]);
  const last = new Line('last', 4, BLUE, [0.42, 0.6, 1]);
  const rail = new Line('queue', 4, BLUE, BLUE);
  const trail = new Line('trail', 5, RED, RED);
  const critical = new Line('critical', 5, RED, RED);
  const unclear = new Line('unclear', 5, INK, INK);
  const people = new Beads('people', 6, WAITING.length - 1);
  const visits = new Beads('visits', 6, 7);
  const lines = [route, last, rail, trail, critical, unclear];
  const group = new Group();
  group.add(monitor.mesh, ...lines.map((line) => line.mesh), people.mesh, visits.mesh);
  trail.uniforms.uWidth.value = 3.5;
  for (const way of [critical, unclear]) way.uniforms.uFaint.value = 0.26;
  return {
    hall,
    monitor,
    group,
    lines,
    route,
    last,
    rail,
    trail,
    ways: { critical, unclear },
    people,
    visits,
    dispose() {
      monitor.dispose();
      for (const thing of [...lines, people, visits]) thing.dispose();
    },
  };
}

/** Where the visitor looks. Every part of the page has its own place in the same hall. */
function look(hall: HallUniforms, width: number, height: number, line: number, home: number): void {
  const aspect = width / height;
  const narrow = aspect < 0.8;
  const [desk, build, night, end] = ['opd-desk', 'opd-build', 'opd-night', 'opd-end'].map((name) =>
    smoothstep(0.05, 0.95, getProgress(name)),
  ) as [number, number, number, number];
  const wide = Math.min(aspect, 1.9);
  let view: View = [((home / width) * 2 - 1) * aspect, 1 - (2 * line) / height, 1.5, narrow ? 1.7 : 2];
  view = mix(view, [0.1 * wide, 0.42, 1.95, narrow ? 1.6 : 1.85], desk);
  view = mix(view, [-0.3 * wide, 0.06, 1.55, narrow ? 1.7 : 2.05], build);
  view = mix(view, [0.02 * wide, 0.16, 1.5, narrow ? 1.6 : 1.9], night);
  view = mix(view, [0.46 * wide, -0.12, 1.5, narrow ? 1.7 : 2], end);
  hall.uEye.value.set(...view);
  hall.uSize.value.set(narrow ? 1.55 : 3.1, 3.1);
}

export default function OpdTriageScene() {
  const kit = useMemo(() => createScene(), []);
  const compiled = useCompiled(kit.group);
  const scene = useThree((state) => state.scene);
  const room = useRef<ShaderMaterial | null>(null);
  const memory = useRef({
    asked: signals.desk.asked,
    left: 0,
    phase: 0,
    head: -1,
    alarm: 0,
    tint: 0,
    dim: 0,
  });

  useEffect(() => {
    const beat = (time: number): number =>
      heartbeat(time, BPM) * 0.034 * (1 - smoothstep(0.06, 0.16, getProgress('opd-opening')));
    stage.pulse = beat;
    return () => {
      if (stage.pulse === beat) stage.pulse = null;
      room.current = null;
      delete signals.root?.dataset.live;
      kit.dispose();
    };
  }, [kit]);

  useStageFrame(({ time, dt, width, height, unitsPerPixel }) => {
    const { hall, monitor, people, visits, route, last, rail, trail, ways, lines } = kit;
    const { desk, heart, queue, root } = signals;
    const now = memory.current;
    const calm = stageState().motion === 'reduced';

    /* The page hides its own drawings once the hall can be seen. */
    room.current ??=
      (
        scene.children.find(
          (child) => ((child as Mesh).material as ShaderMaterial)?.name === 'backdrop:opd-triage',
        ) as Mesh<never, ShaderMaterial> | undefined
      )?.material ?? null;
    const live = compiled.current && (room.current?.uniforms.uArrive?.value ?? 0) > 0.96;
    kit.group.visible = compiled.current;
    if (root && live !== 'live' in root.dataset) {
      if (live) root.dataset.live = '';
      else delete root.dataset.live;
    }

    const marker = placeOf('opd-line');
    const line = marker ? readRect(marker).y : height * 0.57;
    const opening = getProgress('opd-opening');
    look(hall, width, height, calm ? height * 0.57 : pinned(line, height), heart.home || width / 2);
    const [vx, vy, eye, focal] = hall.uEye.value.toArray();
    const stand = hall.uStand.value;
    stand.x = damp(stand.x, calm || !pointer.fine ? 0 : pointer.x * 0.2, 3, dt);
    stand.y = 40 + (window.scrollY / height) * STRIDE;

    /* Lamps come on one after the other, the furthest first. On the window that is from the line outwards. */
    const lamps = calm ? 1 : progressBetween(opening, 0.2, 0.46);
    hall.uFront.value = lamps >= 1 ? -9 : lamps <= 0 ? 999 : 3.2 / lerp(0.03, 3.6, lamps ** 2.1);
    const sheet = placeOf('opd-day');
    const seam = placeOf('opd-seam');
    const dusk = seam ? readRect(seam).y : 1e5;
    const dawn = calm && sheet ? readRect(sheet).y - readRect(sheet).height / 2 : -1e5;
    hall.uDay.value.set(clamp(1 - (2 * dusk) / height, -9, 9), clamp(1 - (2 * dawn) / height, -9, 9));

    /* The beating light: first the heart, then the visit at the desk, then the monitors. */
    const written = calm ? 3.4 : (time * BPM) / 60;
    const put = (x: number, y: number, depth: number, strength: number): void => {
      const px = ((x / width) * 2 - 1) * (width / height);
      const py = 1 - (2 * y) / height;
      hall.uBeat.value.set(
        stand.x + ((px - vx!) * depth) / focal!,
        clamp(eye! + ((py - vy!) * depth) / focal!, 0.1, 3),
        depth,
        strength,
      );
    };
    const night = smoothstep(0.1, 0.9, getProgress('opd-night'));
    const end = getProgress('opd-end');
    if (night > 0) {
      const strip = placeOf('opd-strip');
      const at = strip ? readRect(strip) : { x: width / 2, y: height / 2 };
      put(at.x, clamp(at.y, -height * 0.2, height * 1.1), 3.6, night * lerp(0.55, 0.16, end));
      hall.uSpan.value = 2.6;
      hall.uShell.value.set(0, 0);
      hall.uBlood.value.set(...MONITOR);
    } else if (getProgress('opd-desk') > 0.02 && !calm) {
      if (now.asked !== desk.asked) {
        now.asked = desk.asked;
        now.left = desk.pulse === null ? 0 : PULSE_SECONDS;
        now.phase = 0;
      }
      now.left = Math.max(0, now.left - dt);
      now.phase += (dt * (desk.pulse ?? 0)) / 60;
      const felt = smoothstep(0, 1.6, now.left);
      const beat = now.left > 0 ? heartbeat(now.phase, 60) : 0;
      now.tint = damp(now.tint, desk.alert ? 1 : 0, 5, dt);
      const at = placeOf('opd-strip-desk');
      const place = at ? readRect(at) : { x: width / 2, y: height / 2 };
      put(place.x, place.y, 2.4, felt * (0.35 + 2.1 * beat));
      hall.uSpan.value = 1.7;
      const since = ((now.phase - 0.08 + 1) % 1) * (60 / (desk.pulse ?? 60));
      hall.uShell.value.set(since * REACH, felt * Math.exp(-since * 3.2));
      hall.uBlood.value.set(
        lerp(0.35, BLOOD[0], now.tint),
        lerp(0.58, BLOOD[1] + 0.12, now.tint),
        lerp(1, BLOOD[2] + 0.12, now.tint),
      );
    } else {
      const beat = heartbeat(written * (60 / BPM), BPM);
      const since = ((written - 0.08 + 1) % 1) * (60 / BPM);
      put(heart.x, heart.y, 2.6, lerp(0.6 + 0.85 * beat, 0.25 + 0.3 * beat, heart.small));
      hall.uSpan.value = 1;
      hall.uShell.value.set(since * REACH, calm ? 0 : 0.9 * Math.exp(-since * 2.6));
      hall.uBlood.value.set(...BLOOD);
    }
    const build = getProgress('opd-build');
    hall.uCool.value = smoothstep(0.2, 1, build);
    readCopy(hall, width, height, dt);

    if (!kit.group.visible) return;

    monitor.mesh.visible = marker !== undefined && lamps < 1 && line > -200;
    if (monitor.mesh.visible)
      monitor.update({
        y: line,
        width,
        height,
        unitsPerPixel,
        /* The R peak lands just before the first sound of the heart. */
        beats: written + 0.226,
        flat: smoothstep(0.08, 0.2, opening),
        gain:
          (stageState().phase === 'departing' ? 0 : 1 - clamp(stage.travel.value * 1.6)) *
          (1 - smoothstep(0.1, 0.6, lamps)),
      });

    for (const { uniforms } of [...lines, people, visits]) {
      uniforms.uWindow.value.set(width, height);
      uniforms.uUnit.value = unitsPerPixel;
    }

    /* The waiting line. */
    const row = queue.from?.getBoundingClientRect();
    const seen = row !== undefined && row.top > -80 && row.top < height + 80 && queue.lit > 0;
    rail.mesh.visible = trail.mesh.visible = seen;
    people.mesh.visible = seen;
    if (row && seen) {
      rail.build(FULL, FULL_WHEN);
      rail.uniforms.uFrom.value.set(0, row.top);
      rail.uniforms.uHead.value = 1e6;
      rail.uniforms.uGain.value = queue.lit;
      if (signals.trail) trail.build(signals.trail.points, signals.trail.when);
      trail.mesh.visible = !calm && signals.jump > 0.002 && signals.trail !== null;
      trail.uniforms.uFrom.value.set(row.left, row.top);
      trail.uniforms.uHead.value = signals.jump * (signals.trail?.when.at(-1) ?? 0) - queue.size * 1.2;
      let bead = 0;
      queue.at.forEach((x, i) => {
        if (i === URGENT) return;
        people.set(bead++, row.left + x, row.top, queue.size, BEAD.porcelain, queue.shown[i]! * queue.lit);
      });
      people.frame();
    }

    /* The line through the page. */
    route.mesh.visible = signals.route !== null;
    if (signals.route) {
      const top = signals.route.from.getBoundingClientRect().top;
      route.build(signals.route.points, signals.route.when);
      route.uniforms.uFrom.value.set(0, top);
      route.uniforms.uDusk.value.set(dusk, -1e5);
      /* It leaves the waiting line when that lets go of the window, and is soon written further down. */
      const over = -top - signals.release;
      const target = calm
        ? 1e6
        : over <= 0
          ? -1e4
          : height * lerp(0.57, 0.8, clamp(over / (height * 0.5))) - top;
      now.head =
        calm || target < 0 || now.head < 0 || Math.abs(target - now.head) > height * 1.5
          ? target
          : damp(now.head, target, 9, dt);
      route.uniforms.uHead.value = now.head;
      last.mesh.visible = signals.last !== null && top + (signals.last.points[1] ?? 0) < height + 200;
      if (signals.last && last.mesh.visible) {
        last.build(signals.last.points, signals.last.when);
        last.uniforms.uFrom.value.set(0, top);
        last.uniforms.uDusk.value.set(-1e5, -1e5);
        last.uniforms.uHead.value = calm ? 1e6 : getProgress('opd-last') * signals.last.when.at(-1)!;
      }
    }

    /* Three visits on their way through the system. */
    const decision = signals.rail;
    const corner = decision.from?.getBoundingClientRect();
    const near = corner !== undefined && corner.bottom > -60 && corner.top < height + 60;
    visits.mesh.visible = ways.critical.mesh.visible = ways.unclear.mesh.visible = near;
    if (corner && near) {
      for (const { kind, line: way, total } of decision.ways) {
        ways[kind].build(way.points, way.when);
        ways[kind].uniforms.uFrom.value.set(corner.left, corner.top);
        ways[kind].uniforms.uHead.value = calm ? 1e6 : decision.visits[kind][2] * total;
      }
      decision.stops.forEach((y, i) =>
        visits.set(i, corner.left + decision.x, corner.top + y, 9.5, BEAD.stop, 1),
      );
      const { clear, unclear } = decision.visits;
      visits.set(
        5,
        corner.left + unclear[0],
        corner.top + unclear[1],
        9,
        BEAD.unclear,
        unclear[2] > 0 ? 1 : 0,
      );
      visits.set(6, corner.left + clear[0], corner.top + clear[1], 8, BEAD.clear, clear[2] > 0 ? 1 : 0);
      visits.frame();
    }
  });

  return (
    <>
      <Backdrop name="opd-triage" fragment={HALL_GLSL} uniforms={kit.hall} />
      <primitive object={kit.group} dispose={null} />
    </>
  );
}

/** The waiting line reaches across any window. */
const FULL = [-20, 0, 6000, 0];
const FULL_WHEN = [0, 1];

/** The horizon stays on the line while the opening is pinned, and does not leave the window with it. */
const pinned = (line: number, height: number): number => clamp(line, height * 0.2, height * 0.8);

/** Text calms the ruling behind it. The block that fills most of the window decides. */
function readCopy(hall: HallUniforms, width: number, height: number, dt: number): void {
  let best = 0;
  let box: DOMRect | null = null;
  for (const element of signals.copy) {
    const rect = element.getBoundingClientRect();
    const tall = Math.min(rect.bottom, height) - Math.max(rect.top, 0);
    if (tall * rect.width <= best) continue;
    best = tall * rect.width;
    box = rect;
  }
  const { uCopy, uCalm } = hall;
  uCalm.value = damp(uCalm.value, box ? 1 : 0, 5, dt);
  if (!box) return;
  const unit = 2 / height;
  const goal = [
    (box.left + box.width / 2 - width / 2) * unit,
    1 - (box.top + box.height / 2) * unit,
    (box.width / 2) * unit,
    (box.height / 2) * unit,
  ];
  const at = uCopy.value;
  const pace = uCalm.value < 0.1 ? 1 : 1 - Math.exp(-9 * dt);
  at.set(
    lerp(at.x, goal[0]!, pace),
    lerp(at.y, goal[1]!, pace),
    lerp(at.z, goal[2]!, pace),
    lerp(at.w, goal[3]!, pace),
  );
}
