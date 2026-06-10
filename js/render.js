// SVG tile renderer. Tiles are drawn into a 60x84 viewBox; the face styling
// (ivory gradient, depth, shadow) lives in CSS on the .tile wrapper.

import { suitOf, numOf } from './tiles.js';

const NS = 'http://www.w3.org/2000/svg';
const MAN_KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const HONOR_KANJI = { 27: '東', 28: '南', 29: '西', 30: '北', 31: '', 32: '發', 33: '中' };

const INK = '#27323f';
const RED = '#c0392b';
const GREEN = '#2c6e49';
const BLUE = '#33597f';

function svgEl(tag, attrs, text) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
}

function kanjiText(x, y, str, size, fill, weight = 800) {
  return svgEl('text', {
    x, y, 'text-anchor': 'middle', 'font-size': size, fill,
    'font-family': "'Shippori Mincho B1','Yu Mincho','Hiragino Mincho ProN',serif",
    'font-weight': weight,
  }, str);
}

function dot(g, x, y, r, ring, center) {
  g.append(svgEl('circle', { cx: x, cy: y, r, fill: ring }));
  g.append(svgEl('circle', { cx: x, cy: y, r: r * 0.55, fill: center }));
}

const PIN_LAYOUT = {
  1: [[30, 42]],
  2: [[30, 21], [30, 63]],
  3: [[16, 17], [30, 42], [44, 67]],
  4: [[18, 21], [42, 21], [18, 63], [42, 63]],
  5: [[16, 17], [44, 17], [30, 42], [16, 67], [44, 67]],
  6: [[18, 16], [42, 16], [18, 42], [42, 42], [18, 68], [42, 68]],
  7: [[14, 13], [30, 18], [46, 23], [18, 48], [42, 48], [18, 71], [42, 71]],
  8: [[18, 13], [42, 13], [18, 33], [42, 33], [18, 53], [42, 53], [18, 73], [42, 73]],
  9: [[16, 16], [30, 16], [44, 16], [16, 42], [30, 42], [44, 42], [16, 68], [30, 68], [44, 68]],
};

function drawPin(g, n, red) {
  const pts = PIN_LAYOUT[n];
  if (n === 1) {
    const [x, y] = pts[0];
    g.append(svgEl('circle', { cx: x, cy: y, r: 19, fill: 'none', stroke: red ? RED : BLUE, 'stroke-width': 3 }));
    g.append(svgEl('circle', { cx: x, cy: y, r: 13, fill: red ? RED : '#b6452f' }));
    g.append(svgEl('circle', { cx: x, cy: y, r: 5, fill: '#f6f1e0' }));
    return;
  }
  const r = n <= 4 ? 8 : n <= 7 ? 7 : 6.4;
  pts.forEach(([x, y], i) => {
    let ring = BLUE, center = '#7da2c4';
    if (!red && n === 5 && i === 2) { ring = RED; center = '#e08a76'; }
    if (red) { ring = RED; center = '#e08a76'; }
    dot(g, x, y, r, ring, center);
  });
}

const SOU_LAYOUT = {
  2: [[30, 10, 26], [30, 48, 26]],
  3: [[30, 10, 26], [17, 48, 26], [43, 48, 26]],
  4: [[18, 10, 26], [42, 10, 26], [18, 48, 26], [42, 48, 26]],
  5: [[16, 8, 23], [44, 8, 23], [30, 30, 24], [16, 53, 23], [44, 53, 23]],
  6: [[15, 10, 26], [30, 10, 26], [45, 10, 26], [15, 48, 26], [30, 48, 26], [45, 48, 26]],
  7: [[30, 6, 21], [15, 32, 21], [30, 32, 21], [45, 32, 21], [15, 57, 21], [30, 57, 21], [45, 57, 21]],
  8: [[13, 10, 28], [24.5, 10, 28], [36, 10, 28], [47.5, 10, 28], [13, 46, 28], [24.5, 46, 28], [36, 46, 28], [47.5, 46, 28]],
  9: [[15, 8, 21], [30, 8, 21], [45, 8, 21], [15, 31.5, 21], [30, 31.5, 21], [45, 31.5, 21], [15, 55, 21], [30, 55, 21], [45, 55, 21]],
};

function stick(g, x, y, h, color, w = 7) {
  g.append(svgEl('rect', { x: x - w / 2, y, width: w, height: h, rx: w / 2, fill: color }));
  g.append(svgEl('rect', { x: x - w / 2, y: y + h / 2 - 1.6, width: w, height: 3.2, fill: '#f6f1e0', opacity: 0.85 }));
}

function drawSou(g, n, red) {
  if (n === 1) {
    // stylized bird
    const c = red ? RED : GREEN;
    g.append(svgEl('path', {
      d: 'M30 14 C20 14 14 22 16 30 C10 30 7 36 9 41 C14 40 18 38 21 35 C20 46 24 52 30 56 C36 52 40 46 39 35 C42 38 46 40 51 41 C53 36 50 30 44 30 C46 22 40 14 30 14 Z',
      fill: c,
    }));
    g.append(svgEl('circle', { cx: 30, cy: 24, r: 3, fill: '#f6f1e0' }));
    g.append(svgEl('path', { d: 'M30 56 L24 74 L30 70 L36 74 Z', fill: red ? RED : '#b6452f' }));
    return;
  }
  const w = n === 8 ? 6 : 7;
  SOU_LAYOUT[n].forEach(([x, y, h], i) => {
    let c = GREEN;
    if (!red) {
      if (n === 5 && i === 2) c = RED;
      if (n === 7 && i === 0) c = RED;
      if (n === 9 && (i === 3 || i === 4 || i === 5)) c = RED;
    } else c = RED;
    stick(g, x, y, h, c, w);
  });
}

// tile: id 0-33, opts: { red, back, small }
export function tileEl(t, opts = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'tile' + (opts.red ? ' aka' : '') + (opts.back ? ' back' : '') + (opts.small ? ' sm' : '') + (opts.rotated ? ' rot' : '');
  if (opts.back) return wrap;

  const svg = svgEl('svg', { viewBox: '0 0 60 84', 'aria-hidden': 'true' });
  const g = svgEl('g', {});
  svg.append(g);

  const suit = suitOf(t);
  const n = numOf(t);
  if (suit === 0) {
    g.append(kanjiText(30, 36, MAN_KANJI[n - 1], 30, opts.red ? RED : INK));
    g.append(kanjiText(30, 72, '萬', 28, RED));
  } else if (suit === 1) {
    drawPin(g, n, !!opts.red);
  } else if (suit === 2) {
    drawSou(g, n, !!opts.red);
  } else {
    if (t === 31) {
      g.append(svgEl('rect', { x: 9, y: 11, width: 42, height: 62, rx: 5, fill: 'none', stroke: BLUE, 'stroke-width': 2.5 }));
      g.append(svgEl('rect', { x: 14, y: 16, width: 32, height: 52, rx: 3, fill: 'none', stroke: BLUE, 'stroke-width': 1.2, opacity: 0.6 }));
    } else {
      const color = t === 32 ? GREEN : t === 33 ? RED : INK;
      g.append(kanjiText(30, 56, HONOR_KANJI[t], 40, color));
    }
  }
  wrap.append(svg);
  wrap.title = '';
  return wrap;
}
