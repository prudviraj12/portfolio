/**
 * Draws words of the page onto a canvas, in the same font and at the same place, line breaks included. So a sheet of
 * paper in a scene and the text in the document are the same thing.
 */

function writeText(
  g: CanvasRenderingContext2D,
  node: Node,
  style: CSSStyleDeclaration,
  frame: DOMRect,
): void {
  const text = node.textContent ?? '';
  if (!text.trim()) return;
  g.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  g.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = g.measureText('x');
  const range = document.createRange();
  /* Words on one line are drawn together, so spacing and kerning stay what they are in the page. */
  let run = { text: '', left: 0, top: Number.NaN, height: 0 };
  const flush = (): void => {
    if (run.text) g.fillText(run.text, run.left, run.top + (run.height - up - down) / 2 + up);
  };
  for (const word of text.matchAll(/\S+\s*/g)) {
    range.setStart(node, word.index);
    range.setEnd(node, word.index + word[0].trimEnd().length);
    const box = range.getClientRects()[0];
    if (!box) continue;
    const top = box.top - frame.top;
    if (Math.abs(top - run.top) < 2) run.text += word[0];
    else {
      flush();
      run = { text: word[0], left: box.left - frame.left, top, height: box.height };
    }
  }
  flush();
}

const textNodes = (element: Element): Node[] => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Node[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
  return nodes;
};

/** All words inside one element, in the font of that element and in the colour that is set on the canvas. */
export function writeWords(g: CanvasRenderingContext2D, element: HTMLElement, frame: DOMRect): void {
  const style = getComputedStyle(element);
  for (const node of textNodes(element)) writeText(g, node, style, frame);
}

/**
 * A whole page: every word in its own font and colour, underlines of links, the paths of drawings, and a hairline above
 * everything that is marked `data-rule`.
 */
export function printPage(element: HTMLElement, ratio: number): HTMLCanvasElement {
  const frame = element.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(frame.width * ratio));
  canvas.height = Math.max(2, Math.round(frame.height * ratio));
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(canvas.width / frame.width, canvas.height / frame.height);

  for (const line of element.querySelectorAll<HTMLElement>('[data-rule]')) {
    const box = line.getBoundingClientRect();
    g.fillStyle = 'rgba(30, 42, 32, 0.28)';
    g.fillRect(box.left - frame.left, box.top - frame.top, box.width, 1);
  }
  for (const node of textNodes(element)) {
    const parent = node.parentElement!;
    const style = getComputedStyle(parent);
    g.fillStyle = style.color;
    writeText(g, node, style, frame);
  }
  for (const link of element.querySelectorAll<HTMLElement>('a')) {
    const range = document.createRange();
    range.selectNodeContents(link.querySelector('span') ?? link);
    g.fillStyle = getComputedStyle(link).color;
    for (const box of range.getClientRects())
      g.fillRect(box.left - frame.left, box.bottom - frame.top + 1, box.width, 1.2);
  }
  for (const drawing of element.querySelectorAll<SVGSVGElement>('svg[data-print]')) {
    const box = drawing.getBoundingClientRect();
    const view = drawing.viewBox.baseVal;
    if (!box.width || !view.width) continue;
    const scale = Math.min(box.width / view.width, box.height / view.height);
    g.save();
    g.translate(
      box.left - frame.left + (box.width - view.width * scale) / 2,
      box.top - frame.top + (box.height - view.height * scale) / 2,
    );
    g.scale(scale, scale);
    g.lineCap = g.lineJoin = 'round';
    for (const part of drawing.querySelectorAll('path')) {
      const style = getComputedStyle(part);
      const path = new Path2D(part.getAttribute('d')!);
      g.globalAlpha = Number(style.opacity);
      if (style.fill !== 'none') {
        g.fillStyle = style.fill;
        g.fill(path);
      }
      if (style.stroke !== 'none') {
        g.strokeStyle = style.stroke;
        g.lineWidth = Number.parseFloat(style.strokeWidth);
        g.stroke(path);
      }
    }
    g.restore();
  }
  return canvas;
}
