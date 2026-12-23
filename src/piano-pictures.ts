import type { Kind } from './pianos';

/** Small drawings of pianos, as SVG markup. */

interface Finish {
  body: string;
  /** Parts turned away from the light. */
  shade: string;
  /** Edges and the inside of the lid. */
  shine: string;
}

const BLACK: Finish = { body: '#23262d', shade: '#121419', shine: '#4a505c' };
const BROWN: Finish = { body: '#7a4526', shade: '#532c16', shine: '#a86a40' };
const WHITE: Finish = { body: '#fbfbf9', shade: '#cfd4da', shine: '#ffffff' };
const WALNUT: Finish = { body: '#a5692f', shade: '#744417', shine: '#d79a55' };
const GOLD = '#d2a244';

const box = (x: number, y: number, width: number, height: number, fill: string, round = 0) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${round}" fill="${fill}"/>`;

const shape = (path: string, fill: string, more = '') => `<path d="${path}" fill="${fill}" ${more}/>`;

/** A row of keys. Black ones stand in twos and threes, as they should. */
function keys(x: number, y: number, width: number, height: number, count: number): string {
  const step = width / count;
  const lines = Array.from({ length: count - 1 }, (_, i) => `M${(x + (i + 1) * step).toFixed(2)} ${y}v${height}`);
  const black = Array.from({ length: count - 1 }, (_, i) => i)
    .filter((i) => ![2, 6].includes(i % 7))
    .map((i) => box(+(x + (i + 1) * step - step * 0.3).toFixed(2), y, +(step * 0.6).toFixed(2), height * 0.6, '#17191e'));
  return `${box(x, y, width, height, '#fdfdfb')}<path d="${lines.join('')}" stroke="#9aa3ae" stroke-width=".5"/>${black.join('')}`;
}

const pedals = (y: number) => [55, 59, 63].map((x) => box(x, y, 2.2, 4.5, GOLD, 1)).join('');

const upright = ({ body, shade, shine }: Finish) =>
  box(19, 11, 82, 40, body) +
  box(16, 7.5, 88, 4.5, shine, 1.5) +
  box(25, 17, 70, 19, shade, 1.5) +
  box(26, 18, 68, 17, body, 1) +
  box(40, 33.5, 40, 2, shine, 1) +
  box(22, 56, 76, 23, shade) +
  box(28, 60, 64, 15, body, 1) +
  box(13, 40, 6, 15, body, 1.5) +
  box(101, 40, 6, 15, body, 1.5) +
  keys(19, 43, 82, 8.5, 28) +
  box(13, 51.5, 94, 5, shine, 1) +
  box(14, 56.5, 6, 25, body, 1) +
  box(100, 56.5, 6, 25, body, 1) +
  box(20, 78, 80, 3.5, body) +
  pedals(78.5);

const grand = ({ body, shade, shine }: Finish, leg = body) =>
  // The raised lid, and the stick that holds it.
  shape('M24 37L17 14Q34 3 62 5T101 17L98 37z', body, `stroke="${shade}" stroke-width=".8"`) +
  shape('M28 36L22 16Q38 7 61 9T96 19.500L94 36z', shine, 'opacity=".55"') +
  shape('M79 37L89 20', 'none', `stroke="${GOLD}" stroke-width="1.2"`) +
  box(24, 34, 74, 5, GOLD, 1) +
  box(41, 27, 38, 10, shade, 1.5) +
  box(42, 28, 36, 8, body, 1) +
  box(15, 36.5, 92, 13, body, 3) +
  keys(21, 40, 80, 8.5, 28) +
  box(15, 48.5, 92, 6.5, shade, 2.5) +
  box(15, 48.5, 92, 3, shine, 1.5) +
  [19, 95].map((x) => shape(`M${x} 55h8l-1.800 24h-4.400z`, leg) + box(x + 2.3, 79, 3.4, 3.5, GOLD, 1.7)).join('') +
  shape('M56 55h1.600v20h-1.600zM63 55h1.600v20h-1.600z', leg) +
  box(52, 74, 17, 4.5, body, 1.5) +
  pedals(77);

const digital =
  box(18, 28, 84, 14, BLACK.body, 1.5) +
  box(15, 25, 90, 4, BLACK.shine, 1.5) +
  box(52, 31.5, 16, 4, '#5d86a8', 1) +
  [24, 29, 34, 86, 91].map((x) => `<circle cx="${x}" cy="33.500" r="1.300" fill="#8d97a6"/>`).join('') +
  keys(19, 38, 82, 9.5, 28) +
  box(14, 47.5, 92, 5, BLACK.body, 1) +
  box(17, 52, 6, 29, BLACK.body) +
  box(97, 52, 6, 29, BLACK.body) +
  box(23, 58, 74, 11, BLACK.shade) +
  box(13, 79, 14, 3.5, BLACK.shine, 1) +
  box(93, 79, 14, 3.5, BLACK.shine, 1) +
  box(48, 74, 24, 6, BLACK.body, 1) +
  pedals(77);

/** A flat instrument seen from above, with its controls. */
const slab = (y: number, height: number, controls: string) =>
  box(8, y, 104, height, BLACK.body, 3) +
  box(8, y, 104, 2, BLACK.shine, 1) +
  controls +
  box(8, y + height - 2, 104, 3.5, BLACK.shade, 1.5);

const knob = (x: number, y: number, size = 2) =>
  `<circle cx="${x}" cy="${y}" r="${size}" fill="#8d97a6"/><path d="M${x} ${y}v-${size}" stroke="#23262d" stroke-width=".8"/>`;

const stage =
  shape('M22 46L13 82M98 46L107 82M34 46L30 78M86 46L90 78', 'none', 'stroke="#31353e" stroke-width="3" stroke-linecap="round"') +
  slab(26, 22, box(50, 29.5, 20, 4, '#5d86a8', 1) + knob(20, 31.5) + knob(28, 31.5) + keys(12, 35.5, 96, 10.5, 33));

const keyboard =
  shape('M30 44L88 80M90 44L32 80', 'none', 'stroke="#31353e" stroke-width="3.600" stroke-linecap="round"') +
  shape('M24 81h18M78 81h18', 'none', 'stroke="#31353e" stroke-width="3.600" stroke-linecap="round"') +
  `<circle cx="60" cy="62" r="2.600" fill="${GOLD}"/>` +
  slab(22, 24, box(44, 26, 32, 5, '#5d86a8', 1) + [14, 18, 22, 26, 30].map((x) => box(x, 26, 2.4, 5, '#4a505c', 1.2)).join('') + knob(88, 28.5) + knob(98, 28.5) + keys(12, 33.5, 96, 10.5, 29));

const portable = slab(
  26,
  38,
  box(46, 31, 28, 7, '#5d86a8', 1) +
    [15, 19, 23, 27, 31, 35].map((x) => box(x, 31, 2.4, 7, '#4a505c', 1.2)).join('') +
    [82, 88, 94, 100].map((x) => box(x, 31, 4, 2.8, '#8d97a6', 0.8) + box(x, 35.2, 4, 2.8, '#8d97a6', 0.8)).join('') +
    keys(12, 42, 96, 19, 22),
);

const synthesizer = slab(
  18,
  52,
  [16, 25, 34, 43].map((x) => knob(x, 26, 2.8) + knob(x, 35, 2.8)).join('') +
    box(52, 23, 20, 9, '#5d86a8', 1) +
    [80, 86, 92, 98, 104].map((x, i) => box(x - 0.6, 23, 1.2, 15, '#4a505c') + box(x - 2, 25 + ((i * 5) % 9), 4, 2.6, '#c9cfd8', 0.6)).join('') +
    [53, 58, 63, 68].map((x) => box(x, 35, 3, 2.4, '#d9574f', 0.6)).join('') +
    box(12, 44, 3.4, 20, '#4a505c', 1.5) +
    box(17, 44, 3.4, 20, '#4a505c', 1.5) +
    keys(24, 43, 84, 24, 17),
);

const PICTURES: Record<Kind, string> = {
  upright: upright(BLACK),
  brownUpright: upright(BROWN),
  grand: grand(BLACK),
  whiteGrand: grand(WHITE, '#dfe3e8'),
  harpsichord: grand(WALNUT),
  digital,
  stage,
  keyboard,
  portable,
  synthesizer,
};

/** Where the shadow lies: under the feet, or right below what has none. */
const FLOOR: Partial<Record<Kind, number>> = { portable: 66, synthesizer: 72 };

export const pictureOf = (kind: Kind) =>
  `<svg class="picture" viewBox="0 0 120 90" fill="none" aria-hidden="true"><ellipse cx="60" cy="${FLOOR[kind] ?? 82}" rx="${kind in FLOOR ? 54 : 50}" ry="3.500" fill="#10202b" opacity=".14"/>${PICTURES[kind]}</svg>`;
