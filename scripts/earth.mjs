import sharp from 'sharp';
import { feature } from 'topojson-client';
import { readFile } from 'node:fs/promises';
const atlas = JSON.parse(await readFile('node_modules/world-atlas/land-110m.json', 'utf8'));
const land = feature(atlas, atlas.objects.land);
const path = land.features
  .flatMap((f) => f.geometry.coordinates)
  .flatMap((p) =>
    p.map((r) => 'M' + r.map(([x, y]) => [(x + 180) * 5, (90 - y) * 5].join(',')).join('L') + 'Z'),
  )
  .join('');
await sharp(
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="900"><rect width="100%" height="100%"/><path fill="white" fill-rule="evenodd" d="' +
      path +
      '"/></svg>',
  ),
)
  .greyscale()
  .png({ palette: true })
  .toFile('public/media/earth.png');
