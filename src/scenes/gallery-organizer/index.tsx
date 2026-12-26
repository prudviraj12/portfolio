'use client';

import { useMemo } from 'react';
import { Backdrop } from '@/stage/Backdrop';
import { createLight, ROOM } from './light';
import { Phone } from './Phone';
import { Room } from './Room';

/**
 * A phone, and the room inside it. In front of the phone it is dark. Behind its glass lies a deep lavender space in
 * which the ten sample photographs float, and sort themselves while the visitor reads.
 */
export default function GalleryScene() {
  const light = useMemo(() => createLight(), []);
  return (
    <>
      <Phone light={light} />
      <Room light={light} />
      {/* Last, because it is painted with what the other two have just decided. */}
      <Backdrop name="gallery-organizer" fragment={ROOM} uniforms={light} scale={0.5} />
    </>
  );
}
