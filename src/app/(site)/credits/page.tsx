import type { Metadata } from 'next';
import styles from '@/components/ui/prose.module.css';

export const metadata: Metadata = {
  title: 'Credits',
  description: 'Fonts, data and open source software used on this site.',
  alternates: { canonical: '/credits' },
};

export default function Credits() {
  return (
    <div className={styles.page}>
      <h1>Credits</h1>
      <p>
        Every form, drawing, sample picture and sound on this site was made for it. These are the parts that
        came from others.
      </p>

      <h2>Earth and gallery</h2>
      <p>
        Land boundaries from Natural Earth via{' '}
        <a href="https://github.com/topojson/world-atlas">World Atlas</a>. The lettering on sample documents
        uses Kalam, Patrick Hand, Caveat and STIX Two Text under SIL Open Font License 1.1.
      </p>
      <h2>Software</h2>
      <p>
        Built with Next.js, React, Three.js, React Three Fiber, Zustand, Zod, Better Auth and node-postgres
        (MIT), Drizzle ORM, PGlite and sharp (Apache 2.0), Nodemailer (MIT-0) and GSAP (standard no-charge
        licence).
      </p>
      <h2>Typefaces</h2>
      <ul>
        <li>
          <a href="https://github.com/Element-Type/HostGrotesk">Host Grotesk</a>, Copyright 2023 The Host
          Grotesk Project Authors. SIL Open Font License 1.1.
        </li>
        <li>
          <a href="https://github.com/JetBrains/JetBrainsMono">JetBrains Mono</a>, Copyright 2020 The
          JetBrains Mono Project Authors. SIL Open Font License 1.1.
        </li>
      </ul>
    </div>
  );
}
