/** Draws the three ink plates of one page, dark where there is ink. Runs in the browser that render.mjs opens. */
export function drawPlates(id, W, H) {
  const plates = {};
  for (const name of ['cobalt', 'vermilion', 'black']) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    plates[name] = g;
  }
  const { cobalt, vermilion, black } = plates;
  const ink = (tone) => {
    const value = Math.round(255 * (1 - tone));
    return `rgb(${value},${value},${value})`;
  };
  const text = (
    g,
    value,
    x,
    y,
    size,
    { font = 'Grotesk', weight = 500, align = 'left', tone = 1, track = 0 } = {},
  ) => {
    g.fillStyle = ink(tone);
    g.font = `${weight} ${size}px "${font}"`;
    g.letterSpacing = `${track}px`;
    g.textAlign = align;
    g.fillText(value, x, y);
    g.letterSpacing = '0px';
  };
  const line = (g, points, width, tone = 1) => {
    g.strokeStyle = ink(tone);
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  const disc = (g, x, y, r, tone = 1) => {
    g.fillStyle = typeof tone === 'number' ? ink(tone) : tone;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  const ring = (g, x, y, r, width, tone = 1) => {
    g.strokeStyle = ink(tone);
    g.lineWidth = width;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.stroke();
  };

  if (id === 'record') {
    text(black, 'Experiment 4', 110, 190, 44, { weight: 520 });
    text(black, 'Page 1 of 6', W - 110, 190, 34, { align: 'right' });
    text(cobalt, 'Period of a', 104, 330, 124, { weight: 640, track: -5 });
    text(cobalt, 'pendulum', 104, 444, 124, { weight: 640, track: -5 });
    text(black, 'How does the time of one swing depend on the length of the string?', 110, 520, 35, {
      font: 'STIX',
    });
    /* The apparatus: a stand, a string and three moments of one swing. */
    const [px, py, length] = [300, 640, 400];
    line(
      black,
      [
        [180, py],
        [420, py],
      ],
      14,
    );
    for (const [angle, tone] of [
      [-0.42, 0.28],
      [0, 0.28],
      [0.42, 1],
    ]) {
      const bx = px + Math.sin(angle) * length;
      const by = py + Math.cos(angle) * length;
      line(
        black,
        [
          [px, py],
          [bx, by],
        ],
        4,
        tone === 1 ? 1 : 0.45,
      );
      const shade = vermilion.createRadialGradient(bx - 16, by - 18, 4, bx, by, 54);
      shade.addColorStop(0, ink(tone * 0.25));
      shade.addColorStop(1, ink(tone));
      disc(vermilion, bx, by, 50, shade);
    }
    cobalt.setLineDash([4, 18]);
    cobalt.strokeStyle = ink(1);
    cobalt.lineWidth = 6;
    cobalt.beginPath();
    cobalt.arc(px, py, length + 74, Math.PI / 2 - 0.42, Math.PI / 2 + 0.42);
    cobalt.stroke();
    cobalt.setLineDash([]);
    /* Readings. */
    const rows = [
      ['Length', 'Period'],
      ['0.20 m', '0.90 s'],
      ['0.40 m', '1.27 s'],
      ['0.60 m', '1.55 s'],
      ['0.80 m', '1.79 s'],
      ['1.00 m', '2.01 s'],
    ];
    rows.forEach(([a, b], i) => {
      const y = 690 + i * 74;
      text(black, a, 700, y, 40, { font: i ? 'STIX' : 'Grotesk', weight: i ? 400 : 600 });
      text(black, b, W - 120, y, 40, { font: i ? 'STIX' : 'Grotesk', weight: i ? 400 : 600, align: 'right' });
      line(
        black,
        [
          [700, y + 24],
          [W - 120, y + 24],
        ],
        i ? 2 : 5,
        i ? 0.5 : 1,
      );
    });
    /* The curve on graph paper. */
    const [x0, y0, x1, y1] = [150, 1575, W - 120, 1205];
    for (let x = x0; x <= x1 + 1; x += 31)
      line(
        cobalt,
        [
          [x, y0],
          [x, y1 - 30],
        ],
        (x - x0) % 155 ? 1.5 : 3,
        0.42,
      );
    for (let y = y0; y >= y1 - 31; y -= 31)
      line(
        cobalt,
        [
          [x0, y],
          [x1, y],
        ],
        (y0 - y) % 155 ? 1.5 : 3,
        0.42,
      );
    line(
      black,
      [
        [x0, y1 - 40],
        [x0, y0],
        [x1 + 10, y0],
      ],
      6,
    );
    const place = (l, t) => [x0 + ((x1 - x0) * l) / 1.1, y0 - ((y0 - y1) * t) / 2.1];
    const curve = [];
    for (let l = 0; l <= 1.08; l += 0.02) curve.push(place(l, 2 * Math.PI * Math.sqrt(l / 9.8)));
    line(vermilion, curve, 11);
    for (const [l, t] of [
      [0.2, 0.9],
      [0.4, 1.27],
      [0.6, 1.55],
      [0.8, 1.79],
      [1, 2.01],
    ])
      disc(black, ...place(l, t), 15);
    text(black, 'Length', x1, y0 + 56, 34, { align: 'right' });
    text(black, 'Period', x0 + 22, y1 - 42, 34);
  } else if (id === 'poster') {
    /* Evening light behind a ball that is larger than the page. */
    const glow = vermilion.createLinearGradient(0, 0, 0, H * 0.86);
    glow.addColorStop(0, ink(1));
    glow.addColorStop(0.5, ink(0.74));
    glow.addColorStop(1, ink(0.06));
    vermilion.fillStyle = glow;
    vermilion.fillRect(0, 0, W, H);
    const [cx, cy, r] = [830, 620, 520];
    disc(vermilion, cx, cy, r, 0);
    const shade = cobalt.createRadialGradient(cx - 210, cy - 230, 40, cx, cy, r);
    shade.addColorStop(0, ink(0));
    shade.addColorStop(0.55, ink(0.14));
    shade.addColorStop(1, ink(0.86));
    disc(cobalt, cx, cy, r, shade);
    /* The panels of a truncated icosahedron: whichever of its 32 faces is closest to a point on the ball. */
    const phi = (1 + Math.sqrt(5)) / 2;
    const faces = [];
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        for (const [x, y, z, k, dark] of [
          [0, u, v * phi, 1.902113 * 2.3274, 1],
          [u / phi, 0, v * phi, 1.7320508 * 2.2673, 0],
        ])
          faces.push([x / k, y / k, z / k, dark], [y / k, z / k, x / k, dark], [z / k, x / k, y / k, dark]);
        for (const w of [-1, 1]) faces.push([u, v, w].map((c) => c / (1.7320508 * 2.2673)).concat(0));
      }
    const pixels = black.getImageData(0, 0, W, H);
    const turn = ([x, y, z], ax, ay, az) => {
      [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
      [x, z] = [x * Math.cos(ay) + z * Math.sin(ay), -x * Math.sin(ay) + z * Math.cos(ay)];
      return [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az), z];
    };
    for (let y = Math.max(0, cy - r - 8); y < Math.min(H, cy + r + 8); y++)
      for (let x = Math.max(0, cx - r - 8); x < W; x++) {
        const [dx, dy] = [(x - cx) / r, (y - cy) / r];
        const away = Math.hypot(dx, dy);
        let tone = Math.max(0, 1 - Math.abs(away - 1) * r * 0.16);
        if (away < 1) {
          const [nx, ny, nz] = turn([dx, dy, Math.sqrt(1 - away * away)], 0.42, -0.36, 0.2);
          let first = -1;
          let second = -1;
          let dark = 0;
          for (const [fx, fy, fz, isDark] of faces) {
            const d = nx * fx + ny * fy + nz * fz;
            if (d > first) [second, first, dark] = [first, d, isDark];
            else if (d > second) second = d;
          }
          tone = Math.max(tone, dark, Math.min(1, Math.max(0, 1.6 - (first - second) * 175)));
        }
        if (tone > 0)
          pixels.data.fill(Math.round(255 * (1 - Math.min(1, tone))), (y * W + x) * 4, (y * W + x) * 4 + 3);
      }
    black.putImageData(pixels, 0, 0);
    for (const g of [cobalt]) {
      text(g, 'Friday', 62, 1290, 268, { weight: 680, track: -14 });
      text(g, 'five-a-side', 62, 1476, 214, { weight: 680, track: -11 });
    }
    text(black, 'Main ground, 5 pm', 76, 1600, 44, { weight: 560 });
    text(black, 'Bring water and a friend', W - 76, 1600, 44, { weight: 560, align: 'right' });
  } else {
    text(cobalt, 'Lecture 7', 110, 200, 44, { weight: 520 });
    text(black, 'Data structures', W - 110, 200, 34, { align: 'right' });
    text(black, 'Walking', 102, 350, 150, { weight: 640, track: -7 });
    text(black, 'through a tree', 102, 486, 150, { weight: 640, track: -7 });
    const nodes = {
      1: [600, 660],
      2: [370, 850],
      3: [830, 850],
      4: [235, 1050],
      5: [505, 1050],
      6: [965, 1050],
    };
    for (const [a, b] of [
      [1, 2],
      [1, 3],
      [2, 4],
      [2, 5],
      [3, 6],
    ])
      line(black, [nodes[a], nodes[b]], 9);
    for (const [name, [x, y]] of Object.entries(nodes)) {
      const leaf = '456'.includes(name);
      for (const g of [cobalt, vermilion, black]) disc(g, x, y, 74, 0);
      const plate = leaf ? vermilion : cobalt;
      const shade = plate.createLinearGradient(x - 60, y - 70, x + 60, y + 74);
      shade.addColorStop(0, ink(leaf ? 0.18 : 0.62));
      shade.addColorStop(1, ink(1));
      disc(plate, x, y, 74, shade);
      ring(black, x, y, 74, 8);
      text(black, name, x, y + 26, 78, { weight: 680, align: 'center' });
    }
    const orders = [
      ['In order', '4  2  5  1  3  6'],
      ['Root first', '1  2  4  5  3  6'],
      ['Root last', '4  5  2  6  3  1'],
    ];
    orders.forEach(([name, value], i) => {
      const y = 1256 + i * 100;
      text(black, name, 110, y, 48, { weight: 560 });
      text(cobalt, value, 440, y, 60, { weight: 640 });
      line(
        black,
        [
          [110, y + 32],
          [W - 110, y + 32],
        ],
        2,
        0.5,
      );
    });
    text(vermilion, 'left, me, right', 872, 1250, 50, { font: 'Caveat', weight: 700 });
    text(black, 'Page 1 of 12', W - 110, 1610, 34, { align: 'right' });
    text(black, 'Which order prints a search tree sorted?', 110, 1610, 38, { font: 'STIX' });
  }
  return Object.fromEntries(
    Object.entries(plates).map(([name, g]) => [name, g.canvas.toDataURL('image/png')]),
  );
}
