/**
 * Makes the ten sample pictures of the Gallery Organizer project. All of them are drawn by this script:
 * five memories computed as small scenes in shaders, and five study documents written on a page and then
 * photographed on a virtual desk. No photo, person or brand is involved.
 *
 *   node scripts/photos/render.mjs                 all ten
 *   node scripts/photos/render.mjs lake football   only these
 *   node scripts/photos/render.mjs --out folder    write somewhere else, for example to compare
 *
 * Needs Google Chrome. The handwriting fonts in ./fonts are used under the SIL Open Font License.
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { drawDocument } from './documents.mjs';
import { SCENES } from './scenes.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = args.indexOf('--out');
const out = path.resolve(flag < 0 ? path.join(here, '../../public/media/gallery') : args[flag + 1]);
const wanted = args.filter((name, i) => i !== flag && (flag < 0 || i !== flag + 1));
const unknown = wanted.filter((name) => !SCENES[name]);
if (unknown.length) throw new Error(`No such picture: ${unknown.join(', ')}`);
await mkdir(out, { recursive: true });

const FONTS = {
  Caveat: 'Caveat.ttf',
  Kalam: 'Kalam-Regular.ttf',
  'Patrick Hand': 'PatrickHand-Regular.ttf',
  'STIX Two Text': 'STIXTwoText.ttf',
};
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--use-angle=d3d11'],
});
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error.message));
page.on('console', (message) => message.type() === 'error' && console.error(message.text()));
await page.setContent('<!doctype html><title>Sample pictures</title>');
for (const [family, file] of Object.entries(FONTS)) {
  const data = (await readFile(path.join(here, 'fonts', file))).toString('base64');
  await page.evaluate(
    async ([name, source]) => {
      const face = new FontFace(name, `url(data:font/ttf;base64,${source})`, { weight: '100 900' });
      document.fonts.add(await face.load());
    },
    [family, data],
  );
}
await page.evaluate(`window.drawDocument = ${drawDocument.toString()}`);

for (const [id, scene] of Object.entries(SCENES)) {
  if (wanted.length && !wanted.includes(id)) continue;
  const started = Date.now();
  const [width, height] = scene.size;
  const url = await page.evaluate(
    async ({ id, fragment, width, height, paper }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
          throw new Error(`${id}: ${gl.getShaderInfoLog(shader)}`);
        return shader;
      };
      const program = gl.createProgram();
      gl.attachShader(
        program,
        compile(
          gl.VERTEX_SHADER,
          '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}',
        ),
      );
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.uniform2f(gl.getUniformLocation(program, 'uSize'), canvas.width, canvas.height);
      if (paper) {
        const drawn = window.drawDocument(id);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, drawn);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      /* Small tiles, so that the graphics card stays free for everything else on the computer. */
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.SCISSOR_TEST);
      for (let y = 0; y < canvas.height; y += 200)
        for (let x = 0; x < canvas.width; x += 400) {
          gl.scissor(x, y, 400, 200);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.finish();
          if (x === 0) await new Promise((resolve) => setTimeout(resolve));
        }
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    },
    { id, fragment: scene.fragment, width, height, paper: Boolean(scene.paper) },
  );
  const image = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  const large = await sharp(image)
    .resize(width, height, { kernel: 'lanczos3' })
    .webp({ quality: 82 })
    .toFile(path.join(out, `${id}.webp`));
  const small = await sharp(image)
    .resize(640, 640, { fit: 'inside', kernel: 'lanczos3' })
    .sharpen({ sigma: 0.6 })
    .webp({ quality: 80 })
    .toFile(path.join(out, `${id}-small.webp`));
  console.log(
    `${id}: ${large.width}x${large.height}, ${Math.round(large.size / 1024)} KB and ${Math.round(small.size / 1024)} KB, ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
}
await browser.close();
