import type { Ref } from 'react';
import { photoSource, type SamplePhoto } from './photos';

/** One sample picture. Small files everywhere except where a picture is looked at closely. */
export function Photo({
  photo,
  large = false,
  silent = false,
  className,
  ref,
}: {
  photo: SamplePhoto;
  large?: boolean;
  /** Already described next to it. */
  silent?: boolean;
  className?: string;
  ref?: Ref<HTMLImageElement>;
}) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element -- pre-compressed files, and the canvas reads exactly the same ones */
    <img
      ref={ref}
      src={photoSource(photo.id, !large)}
      width={photo.width}
      height={photo.height}
      alt={silent ? '' : photo.alt}
      className={className}
      draggable={false}
      loading="lazy"
      decoding="async"
    />
  );
}
