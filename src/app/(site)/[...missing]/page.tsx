import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false, follow: true } };

/** Any unknown address gets the designed 404 inside the persistent stage, with a real 404 status. */
export default function Missing(): never {
  notFound();
}
