/** Writes one study document onto a flat page. The shader in scenes.mjs then photographs that page. */
export function drawDocument(id) {
  const landscape = id === 'whiteboard' || id === 'diagram';
  const canvas = document.createElement('canvas');
  canvas.width = landscape ? 2400 : 1800;
  canvas.height = landscape ? 1800 : 2400;
  const { width: W, height: H } = canvas;
  const g = canvas.getContext('2d');
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wobble = (amount) => (random() + random() - 1) * amount;
  const fill = (color, x = 0, y = 0, w = W, h = H) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };

  /** Handwriting: every letter sits a little differently, and the pen presses unevenly. */
  const write = (text, x, y, size, color, font = 'Caveat', weight = 500) => {
    g.fillStyle = color;
    let at = x;
    const drift = wobble(0.006);
    for (const letter of text) {
      const scale = size * (1 + wobble(0.035));
      g.font = `${weight} ${scale}px "${font}"`;
      g.save();
      g.translate(at, y + (at - x) * drift + wobble(size * 0.02));
      g.rotate(wobble(0.025));
      g.globalAlpha = 0.86 + random() * 0.14;
      g.fillText(letter, 0, 0);
      g.restore();
      at += g.measureText(letter).width;
    }
    return at;
  };
  /** A line drawn without a ruler. */
  const stroke = (points, color, width) => {
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      const steps = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 60));
      g.lineWidth = width * (0.92 + random() * 0.16);
      g.beginPath();
      g.moveTo(ax, ay);
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        g.lineTo(ax + (bx - ax) * t + wobble(3), ay + (by - ay) * t + wobble(3));
      }
      g.stroke();
    }
  };
  const box = (x, y, w, h, color, width) =>
    stroke(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
        [x, y - width],
      ],
      color,
      width,
    );
  const arrow = (from, to, color, width) => {
    stroke([from, to], color, width);
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const wing = (turn) => [
      to[0] - Math.cos(angle + turn) * width * 6,
      to[1] - Math.sin(angle + turn) * width * 6,
    ];
    stroke([wing(0.45), to, wing(-0.45)], color, width);
  };
  const ring = (x, y, r, color, width) => {
    const points = [];
    for (let i = 0; i <= 30; i++) {
      const a = (i / 30) * Math.PI * 2 - 1;
      points.push([x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 0.98]);
    }
    stroke(points, color, width);
  };
  const BLUE = '#1c3596';
  const BLACK = '#23242b';

  if (id === 'notes') {
    fill('#f6f3ea');
    for (let y = 260; y < H - 60; y += 84) fill('rgba(92,140,190,0.42)', 0, y, W, 3);
    fill('rgba(205,70,80,0.55)', 250, 0, 4, H);
    for (const y of [330, 1190, 2070]) {
      g.fillStyle = '#5b4636';
      g.beginPath();
      g.arc(105, y, 34, 0, 7);
      g.fill();
    }
    write('Discrete maths', 300, 178, 118, BLUE, 'Caveat', 700);
    stroke(
      [
        [300, 204],
        [905, 196],
      ],
      BLUE,
      6,
    );
    write('Sets', 300, 332, 100, '#a5242f', 'Caveat', 700);
    write('A = { 1, 2, 3 }      B = { 3, 4 }', 330, 420, 88, BLUE);
    write('A \u222a B = { 1, 2, 3, 4 }', 330, 588, 88, BLUE);
    write('A \u2229 B = { 3 }', 330, 756, 88, BLUE);
    write('A \u2212 B = { 1, 2 }', 330, 924, 88, BLUE);
    ring(1240, 760, 215, BLUE, 6);
    ring(1475, 760, 190, BLUE, 6);
    g.save();
    g.beginPath();
    g.arc(1240, 760, 212, 0, 7);
    g.clip();
    g.beginPath();
    g.arc(1475, 760, 187, 0, 7);
    g.clip();
    for (let x = 1200; x < 1600; x += 22)
      stroke(
        [
          [x, 560],
          [x - 90, 960],
        ],
        '#3e62c4',
        3,
      );
    g.restore();
    write('A', 1090, 780, 96, BLUE, 'Caveat', 700);
    write('B', 1545, 780, 96, BLUE, 'Caveat', 700);
    write('common to both', 1190, 1068, 70, '#a5242f');
    write('Truth table', 300, 1256, 100, '#a5242f', 'Caveat', 700);
    const columns = [360, 560, 790, 1120];
    ['p', 'q', 'p \u2227 q', 'p \u2228 q'].forEach((t, i) =>
      write(t, columns[i], 1424, 92, BLUE, 'Caveat', 700),
    );
    stroke(
      [
        [330, 1452],
        [1370, 1444],
      ],
      BLUE,
      5,
    );
    stroke(
      [
        [715, 1350],
        [722, 1860],
      ],
      BLUE,
      5,
    );
    ['T T T T', 'T F F T', 'F T F T', 'F F F F'].forEach((row, r) =>
      row
        .split(' ')
        .forEach((value, i) => write(value, columns[i] + (i > 1 ? 40 : 0), 1540 + r * 84, 88, BLUE)),
    );
    write('Remember:  \u00ac( p \u2227 q )  =  \u00acp \u2228 \u00acq', 330, 2014, 92, BLUE, 'Caveat', 600);
    box(300, 1920, 1190, 134, '#a5242f', 6);
    write('Practise 4 and 7 before Friday', 330, 2264, 80, BLACK);
  } else if (id === 'question-paper') {
    fill('#f8f7f3');
    g.fillStyle = '#1d1d20';
    const type = (text, x, y, size, weight = 400, align = 'left') => {
      g.font = `${weight} ${size}px "STIX Two Text"`;
      g.textAlign = align;
      g.fillText(text, x, y);
    };
    const wrap = (text, x, y, size, width, leading = 1.34) => {
      g.font = `400 ${size}px "STIX Two Text"`;
      g.textAlign = 'left';
      let line = '';
      let at = y;
      for (const word of text.split(' ')) {
        if (g.measureText(`${line} ${word}`).width > width) {
          g.fillText(line, x, at);
          line = word;
          at += size * leading;
        } else line = line ? `${line} ${word}` : word;
      }
      g.fillText(line, x, at);
      return at + size * leading;
    };
    type('Sample question paper', W / 2, 250, 92, 700, 'center');
    type('Database systems', W / 2, 345, 62, 400, 'center');
    fill('#1d1d20', 170, 402, W - 340, 4);
    type('Answer any four questions', 170, 486, 50, 600);
    type('Practice copy', W - 170, 486, 50, 400, 'right');
    fill('#1d1d20', 170, 520, W - 340, 2);
    let y = 650;
    const questions = [
      'Define a primary key and a foreign key. Show both on two small tables of your own.',
      'What is an inner join? Write one in SQL and describe the rows that it returns.',
      'List the ACID properties and explain why each of them matters when money is moved between accounts.',
      'Draw an entity relationship diagram for a library with books, members and loans.',
      'Explain first, second and third normal form with one example that breaks each rule.',
      'What does an index speed up, and what does it slow down?',
    ];
    questions.forEach((text, i) => {
      type(`${i + 1}.`, 170, y, 52);
      y = wrap(text, 250, y, 52, W - 470) + 74;
    });
    write('good one', 1390, 1190, 84, '#b3202c', 'Caveat', 700);
    ring(200, 1052, 62, '#b3202c', 6);
  } else if (id === 'textbook') {
    fill('#f7f4ea');
    const type = (text, x, y, size, weight = 400) => {
      g.fillStyle = '#212024';
      g.font = `${weight} ${size}px "STIX Two Text"`;
      g.fillText(text, x, y);
    };
    /* Justified lines, the way a printed page is set. */
    const set = (text, x, y, size, width, marked = false) => {
      g.font = `400 ${size}px "STIX Two Text"`;
      const lines = [[]];
      for (const word of text.split(' ')) {
        const line = lines.at(-1);
        if (line.length && g.measureText([...line, word].join(' ')).width > width) lines.push([word]);
        else line.push(word);
      }
      lines.forEach((line, i) => {
        const last = i === lines.length - 1;
        const natural = g.measureText(line.join(' ')).width;
        const extra = last ? 0 : (width - natural) / Math.max(line.length - 1, 1);
        if (marked) {
          g.save();
          g.translate(x - 14, y - size * 0.86);
          g.rotate(wobble(0.004));
          g.fillStyle = 'rgba(255,226,40,0.72)';
          g.fillRect(0, 0, (last ? natural : width) + 28 + wobble(14), size * 1.16);
          g.restore();
        }
        g.fillStyle = '#212024';
        let at = x;
        for (const word of line) {
          g.fillText(word, at, y);
          at += g.measureText(`${word} `).width + extra;
        }
        y += size * 1.42;
      });
      return y;
    };
    type('84', 190, 170, 44);
    type('How a processor runs a program', 420, 170, 44);
    fill('#212024', 190, 196, W - 380, 2);
    type('The instruction cycle', 190, 330, 82, 700);
    let y = 440;
    const size = 47;
    const width = W - 380;
    y = set(
      'A program is a list of very small steps. The processor takes them one at a time, and it does the same three things with each of them: it fetches the step from memory, works out what it means, and carries it out.',
      190,
      y,
      size,
      width,
    );
    y =
      set(
        'The program counter holds the address of the next instruction. After every fetch it moves on by one, unless the instruction itself tells it to jump somewhere else. That single rule is enough to build loops and decisions.',
        190,
        y + 34,
        size,
        width,
        true,
      ) + 60;
    const top = y;
    g.strokeStyle = '#212024';
    g.lineWidth = 5;
    const block = (text, x, by, w, h, tint) => {
      fill(tint, x, by, w, h);
      g.strokeRect(x, by, w, h);
      g.font = '600 46px "STIX Two Text"';
      g.fillStyle = '#212024';
      g.textAlign = 'center';
      g.fillText(text, x + w / 2, by + h / 2 + 16);
      g.textAlign = 'left';
    };
    block('Memory', 230, top + 20, 340, 440, '#dfe7ee');
    block('Control unit', 860, top + 20, 640, 120, '#efe3d2');
    block('Registers', 860, top + 180, 300, 120, '#efe3d2');
    block('Arithmetic', 1200, top + 180, 300, 120, '#efe3d2');
    block('Program counter', 860, top + 340, 640, 120, '#efe3d2');
    for (const [ay, forward] of [
      [80, true],
      [240, false],
      [400, true],
    ])
      arrow(
        forward ? [580, top + ay] : [850, top + ay],
        forward ? [850, top + ay] : [580, top + ay],
        '#212024',
        6,
      );
    type('Figure 4.2  Instructions and data travel on the same path.', 230, top + 540, 40);
    y = set(
      'Registers are the few places a processor can reach without waiting. Reading from memory takes far longer, so a good program keeps the values it needs most often in registers, and the machine tries to guess what will be asked for next.',
      190,
      top + 650,
      size,
      width,
    );
    set(
      'When a guess is right, the work is already done. When it is wrong, the half finished steps are thrown away and the processor starts again from the correct place.',
      190,
      y + 34,
      size,
      width,
    );
    write('exam!', 1632, 770, 70, BLUE, 'Caveat', 700);
  } else if (id === 'whiteboard') {
    fill('#f3f6f6');
    /* What yesterday's lesson left behind. */
    for (let i = 0; i < 46; i++) {
      g.save();
      g.translate(random() * W, random() * H);
      g.rotate(wobble(0.7));
      const smear = g.createLinearGradient(0, 0, 0, 90);
      smear.addColorStop(0, 'rgba(90,110,150,0)');
      smear.addColorStop(0.5, `rgba(90,110,150,${0.02 + random() * 0.035})`);
      smear.addColorStop(1, 'rgba(90,110,150,0)');
      g.fillStyle = smear;
      g.fillRect(-300, 0, 300 + random() * 700, 90);
      g.restore();
    }
    const marker = 'Patrick Hand';
    write('Joins and keys', 170, 240, 150, '#1b2f9c', marker);
    stroke(
      [
        [170, 276],
        [1010, 268],
      ],
      '#1b2f9c',
      11,
    );
    const table = (x, y, name, head, rows) => {
      write(name, x, y - 34, 104, '#bf2430', marker);
      const w = 780;
      box(x, y, w, 118 * (rows.length + 1), '#1b2f9c', 9);
      stroke(
        [
          [x + 360, y],
          [x + 356, y + 118 * (rows.length + 1)],
        ],
        '#1b2f9c',
        8,
      );
      [head, ...rows].forEach((row, r) => {
        row.forEach((cell, c) => write(cell, x + 34 + c * 372, y + 84 + r * 118, 84, '#1b2f9c', marker));
        if (r)
          stroke(
            [
              [x, y + 118 * r],
              [x + w, y + 118 * r + 3],
            ],
            '#1b2f9c',
            r === 1 ? 9 : 6,
          );
      });
    };
    table(
      170,
      510,
      'Student',
      ['roll_no', 'name'],
      [
        ['101', 'Asha'],
        ['102', 'Ravi'],
        ['103', 'Meena'],
      ],
    );
    table(
      1420,
      510,
      'Marks',
      ['roll_no', 'score'],
      [
        ['101', '84'],
        ['103', '91'],
        ['103', '77'],
      ],
    );
    arrow([1400, 560], [975, 560], '#127a3f', 12);
    write('foreign key', 1000, 520, 78, '#127a3f', marker);
    write('SELECT name, score', 170, 1240, 112, '#22252c', marker);
    write('FROM Student JOIN Marks', 170, 1370, 112, '#22252c', marker);
    write('ON Student.roll_no = Marks.roll_no', 170, 1500, 112, '#22252c', marker);
    write('Ravi has no marks yet,', 1530, 1230, 82, '#bf2430', marker);
    write('so he is not in the result', 1530, 1322, 82, '#bf2430', marker);
    g.save();
    g.translate(275, 805);
    g.scale(1.25, 0.62);
    ring(0, 0, 88, '#bf2430', 9);
    g.restore();
  } else {
    fill('#f7f8f6');
    for (let x = 0; x < W; x += 60) fill('rgba(110,170,200,0.4)', x, 0, x % 300 ? 2 : 4, H);
    for (let y = 0; y < H; y += 60) fill('rgba(110,170,200,0.4)', 0, y, W, y % 300 ? 2 : 4);
    const entity = (text, x, y) => {
      box(x, y, 480, 210, BLUE, 9);
      write(text, x + 62, y + 136, 108, BLUE, 'Kalam', 400);
    };
    write('College, first sketch', 180, 235, 120, BLUE, 'Caveat', 700);
    entity('Student', 180, 480);
    entity('Course', 1700, 480);
    entity('Teacher', 1700, 1290);
    const rhombus = (text, x, y) => {
      stroke(
        [
          [x - 270, y],
          [x, y - 160],
          [x + 270, y],
          [x, y + 160],
          [x - 272, y - 2],
        ],
        BLUE,
        9,
      );
      write(text, x - 118, y + 34, 104, BLUE, 'Kalam', 400);
    };
    rhombus('takes', 1180, 585);
    rhombus('gives', 1940, 1000);
    stroke(
      [
        [660, 585],
        [905, 585],
      ],
      BLUE,
      8,
    );
    stroke(
      [
        [1452, 585],
        [1695, 585],
      ],
      BLUE,
      8,
    );
    stroke(
      [
        [1940, 692],
        [1940, 838],
      ],
      BLUE,
      8,
    );
    stroke(
      [
        [1940, 1162],
        [1940, 1286],
      ],
      BLUE,
      8,
    );
    write('many', 680, 550, 92, '#b3202c', 'Caveat', 700);
    write('many', 1500, 550, 92, '#b3202c', 'Caveat', 700);
    write('one', 1980, 1262, 92, '#b3202c', 'Caveat', 700);
    for (const [text, x, y] of [
      ['roll no', 200, 1010],
      ['name', 620, 1120],
    ]) {
      g.save();
      g.translate(x + 150, y);
      g.scale(1, 0.46);
      ring(0, 0, 190, BLUE, 8);
      g.restore();
      write(text, x + 40, y + 30, 92, BLUE, 'Kalam', 400);
    }
    stroke(
      [
        [360, 700],
        [345, 915],
      ],
      BLUE,
      7,
    );
    stroke(
      [
        [500, 700],
        [735, 1030],
      ],
      BLUE,
      7,
    );
    stroke(
      [
        [240, 1052],
        [470, 1048],
      ],
      BLUE,
      6,
    );
    write('underline the key', 190, 1330, 84, '#b3202c');
  }
  return canvas;
}
