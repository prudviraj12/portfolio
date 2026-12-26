export interface SamplePhoto {
  id: string;
  kind: 'study' | 'memory';
  /** Short name used on buttons and in announcements. */
  name: string;
  alt: string;
  width: number;
  height: number;
}

/**
 * Ten original pictures, rendered by `scripts/photos`. Listed the way a camera roll would mix them.
 * Files: /media/gallery/<id>.webp in full size and /media/gallery/<id>-small.webp with a 480 pixel long side.
 */
export const SAMPLE_PHOTOS: readonly SamplePhoto[] = [
  {
    id: 'lake',
    kind: 'memory',
    name: 'Lake at sunset',
    alt: 'The sun setting behind low hills, with a long orange reflection across a lake.',
    width: 1600,
    height: 1200,
  },
  {
    id: 'whiteboard',
    kind: 'study',
    name: 'Whiteboard',
    alt: 'A classroom whiteboard with two database tables, an arrow between their keys and a join written below.',
    width: 1600,
    height: 1200,
  },
  {
    id: 'football',
    kind: 'memory',
    name: 'Football on grass',
    alt: 'A worn football resting on short grass in low evening sun.',
    width: 1200,
    height: 1600,
  },
  {
    id: 'notes',
    kind: 'study',
    name: 'Handwritten notes',
    alt: 'A ruled notebook page with handwritten notes on sets and a small truth table.',
    width: 1200,
    height: 1600,
  },
  {
    id: 'kites',
    kind: 'memory',
    name: 'Kites',
    alt: 'Paper kites in several colours high above flat rooftops in a clear sky.',
    width: 1200,
    height: 1600,
  },
  {
    id: 'question-paper',
    kind: 'study',
    name: 'Question paper',
    alt: 'A printed sample question paper lying on a desk with a pen across one corner.',
    width: 1200,
    height: 1600,
  },
  {
    id: 'cake',
    kind: 'memory',
    name: 'Birthday cake',
    alt: 'A small birthday cake with lit candles in a dark room.',
    width: 1200,
    height: 1600,
  },
  {
    id: 'textbook',
    kind: 'study',
    name: 'Textbook page',
    alt: 'An open textbook page about processors, with one paragraph highlighted in yellow.',
    width: 1200,
    height: 1600,
  },
  {
    id: 'rain',
    kind: 'memory',
    name: 'Rain on a window',
    alt: 'City lights at night, blurred into soft circles behind raindrops on a window.',
    width: 1200,
    height: 1600,
  },
  {
    id: 'diagram',
    kind: 'study',
    name: 'Hand-drawn diagram',
    alt: 'A diagram of linked boxes drawn in blue pen on squared paper.',
    width: 1600,
    height: 1200,
  },
];

export const photoSource = (id: string, small = false): string =>
  `/media/gallery/${id}${small ? '-small' : ''}.webp`;
