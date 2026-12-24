/** Shapes of music symbols from the font that the sheets are drawn with: 250 units are the space between two lines of a staff, and y points up. */
const SHAPES = {
  full: 'M0 -39Q0 20 56 76.5Q112 133 200 133Q250 133 282 107Q314 81 314 38Q314 -26 246.5 -79.5Q179 -133 96 -133Q0 -133 0 -39Z',
  half: 'M278 64Q278 81 266 92Q254 103 235 103Q215 103 194 93Q29 10 29 -63Q33 -82 43 -88.5Q53 -95 78 -95Q134 -86 206 -33.5Q278 19 278 64ZM0 -36Q0 23 56 80.5Q112 138 200 138Q250 138 282 111Q314 84 314 41Q314 -23 246.5 -77.5Q179 -132 96 -132Q0 -132 0 -36Z',
  whole: 'M198 133Q281 133 343 97.5Q405 62 405 0Q405 -64 337 -98.5Q269 -133 178 -133Q99 -133 49.5 -98Q0 -63 0 0Q0 63 57 98Q114 133 198 133ZM293 -21Q293 -1 285 23Q274 53 252 77Q222 108 184 108L164 106Q141 98 128 78Q125 71 120 54Q117 44 117 27Q117 4 126 -30Q135 -63 160 -85Q183 -108 222 -108Q224 -108 240 -106Q268 -99 280 -76Q293 -52 293 -21Z',
  flag8: 'M179 -646Q209 -587 225 -544Q255 -462 255 -406Q255 -332 207 -280Q159 -228 87 -206Q79 -204 0 -190L0 0L22 0Q25 0 34.5 -16Q44 -32 60.5 -56Q77 -80 93 -95Q99 -100 154 -151Q276 -265 276 -392Q276 -464 241 -555Q208 -640 175 -687Q167 -694 162 -694Q157 -694 157 -689L161 -679Q161 -678 165 -671.5Q169 -665 173 -657Q177 -649 179 -646Z',
  flag16: 'M206 -748Q255 -674 255 -599Q255 -530 212 -475.5Q169 -421 87 -396Q79 -394 0 -380L0 -190L0 0L22 0Q25 0 34.5 -16Q44 -32 60.5 -56Q77 -80 93 -95Q99 -100 154 -151Q276 -265 276 -392Q276 -435 259 -488Q276 -533 276 -582Q276 -633 256.5 -686Q237 -739 209 -772Q201 -779 196 -779Q191 -779 191 -774L195 -764Q195 -763 197 -760.5Q199 -758 201.5 -754.5Q204 -751 206 -748ZM248 -463Q255 -432 255 -406Q255 -332 207 -280Q159 -228 87 -206Q71 -202 40 -197Q41 -198 50 -219Q59 -240 69.5 -256.5Q80 -273 93 -285Q99 -290 154 -341Q217 -399 248 -463Z',
  flag32: 'M248 -463Q255 -432 255 -406Q255 -332 207 -280Q159 -228 87 -206Q71 -202 40 -197Q41 -198 50 -219Q59 -240 69.5 -256.5Q80 -273 93 -285Q99 -290 154 -341Q217 -399 248 -463ZM206 -748Q255 -674 255 -599Q255 -530 212 -475.5Q169 -421 87 -396Q79 -394 0 -380L0 -190L0 0L0 190L22 190Q25 190 34.5 174Q44 158 60.5 134Q77 110 93 95Q99 90 154 39Q276 -75 276 -196L276 -202Q275 -271 257 -293Q276 -340 276 -392Q276 -435 259 -488Q276 -533 276 -582Q276 -633 256.5 -686Q237 -739 209 -772Q201 -779 196 -779Q191 -779 191 -774L195 -764Q195 -763 197 -760.5Q199 -758 201.5 -754.5Q204 -751 206 -748ZM247 -270Q255 -248 255 -216Q255 -142 207 -90Q159 -38 87 -16Q71 -12 40 -7Q41 -8 50 -29Q59 -50 69.5 -66.5Q80 -83 93 -95Q99 -100 154 -151Q219 -212 247 -270Z',
  sharp: 'M136 186L136 355L153 355L153 191L197 205L197 114L153 100L153 -65L197 -53L197 -144L153 -157L153 -312L136 -312L136 -162L60 -184L60 -339L43 -339L43 -190L0 -203L0 -113L43 -99L43 68L0 54L0 146L43 159L43 328L60 328L60 165L136 186ZM60 73L60 -94L136 -72L136 96L60 73Z',
  flat: 'M20 110Q74 137 113 137Q142 137 167 124Q190 112 194 86L198 61Q198 22 153 -28Q104 -81 88 -96L0 -175L0 469L20 469L20 110ZM90 106Q54 106 20 77L20 -117Q63 -74 91 -33Q123 16 123 51Q123 56 123.5 63Q124 70 124 71Q124 89 113 101L105 104L90 106Z',
  natural: 'M0 -188L0 351L18 351L18 160L157 182Q157 182 157 -351L140 -351L140 -165L0 -188ZM18 -100L140 -83L140 93L18 74L18 -100Z',
  restWhole: 'M0 -115L0 -10Q0 -3 1.5 -1.5Q3 0 10 0L290 0Q297 0 298.5 -1.5Q300 -3 300 -10L300 -115Q300 -122 298.5 -123.5Q297 -125 290 -125L10 -125Q3 -125 1.5 -123.5Q0 -122 0 -115Z',
  restHalf: 'M0 10L0 115Q0 122 1.5 123.5Q3 125 10 125L290 125Q297 125 298.5 123.5Q300 122 300 115L300 10Q300 3 298.5 1.5Q297 0 290 0L10 0Q3 0 1.5 1.5Q0 3 0 10Z',
  restQuarter: 'M107 292Q85 333 55 363Q55 363 55 366L53 368Q57 372 59 372Q77 372 99 352Q105 346 117 335.5Q129 325 149.5 306Q170 287 188 271Q203 257 216 243Q229 229 234 224Q241 217 244 210Q252 199 252 183Q252 154 216 122Q177 90 166 73Q159 62 155 49Q150 34 145 -1Q163 -59 204 -122Q231 -163 305 -251Q294 -251 251 -231L189 -202L168 -196L145 -195Q108 -195 85 -225L81 -239L80 -251Q80 -284 119 -329Q131 -343 145 -355Q172 -379 173 -385L170 -388Q155 -381 145 -373Q138 -371 100 -347Q67 -328 37 -296Q0 -255 0 -225Q0 -130 80 -130Q140 -130 216 -182Q186 -141 161 -116Q138 -93 88 -51Q45 -16 30 2Q14 22 12 41Q125 137 125 224Q125 259 107 292Z',
  rest8: 'M0 123Q5 148 23.5 164Q42 180 69 183Q110 179 122 154Q126 146 132 132Q132 108 121 97Q114 86 81 77L93 74L108 73Q140 73 175.5 89.5Q211 106 230 129Q244 144 254 171Q257 172 264.5 173Q272 174 276 174L136 -250L100 -250L211 80Q193 69 158 64L106 56L96 56L76 57Q76 57 73.5 58Q71 59 66 60.5Q61 62 55 63Q0 76 0 123Z',
  rest16: 'M133 -111Q133 -158 81 -166Q94 -170 106 -170Q153 -170 196 -123L262 74Q212 49 150 49Q116 49 105 57Q50 67 50 116Q62 168 118 174Q150 170 160 162Q170 154 182 126Q182 124 182.5 122Q183 120 183 119Q183 100 167.5 86Q152 72 131 70Q140 64 157 64Q199 67 245 93Q268 107 280 122Q292 137 304 164L311 165L321 167L325 167Q289 57 217.5 -162.5Q146 -382 110 -492L73 -492L181 -168Q150 -188 99 -188Q69 -188 56 -178Q1 -169 1 -120Q13 -66 69 -60Q101 -66 111 -74Q121 -82 133 -111Z',
  rest32: 'M69 -54Q103 -61 112.5 -68Q122 -75 132 -104Q132 -126 128 -133Q117 -150 81 -159Q89 -163 106 -163Q135 -163 167 -141Q175 -136 182.5 -129.5Q190 -123 194 -119L197 -115L258 72Q220 51 177 51Q149 51 131 60Q77 74 77 121Q91 179 145 179Q171 179 189.5 162.5Q208 146 208 122Q208 107 198 92Q190 82 159 74Q172 69 183 69Q207 69 231.5 83Q256 97 271 114L337 312Q332 307 324.5 304.5Q317 302 301 299Q285 296 282 295Q275 293 267 291Q259 289 254.5 288Q250 287 247 287L232 287L204 289Q190 290 181 295Q125 306 125 354Q141 413 197 413Q244 413 258 364Q258 338 246.5 327Q235 316 207 309Q214 303 231 303Q250 303 276 311Q361 338 377 403L395 405L399 404L111 -485L74 -485L180 -167Q154 -182 108 -182Q74 -182 56 -173Q28 -167 14.5 -153Q1 -139 1 -112Q13 -60 69 -54Z',
};

/** Thin arrows, as in the font of the page. */
const ARROWS = {
  up: 'M421.4 175.9Q391.1 170.6 355.6 156.1Q320.1 141.7 288.8 117.5Q257.5 93.4 238.7 59.1H234.7L241.4 660.0H179.9L186.6 59.1H182.6Q160.7 95.3 129.4 119.1Q98.2 142.9 64.7 156.5Q31.2 170.2 0.0 176.6V108.8Q36.7 104.4 70.7 90.7Q104.7 77.0 134.7 54.5Q164.7 31.9 189.6 0.0H231.7Q256.7 30.9 284.7 53.5Q312.8 76.0 346.4 89.7Q380.0 103.4 421.4 108.8Z',
  down: 'M0.0 484.1Q30.4 488.5 65.9 503.0Q101.3 517.4 133.1 541.5Q164.8 565.6 182.7 600.9H186.7L180.0 0.0H241.5L234.8 600.9H238.8Q261.7 564.6 292.5 540.8Q323.2 517.1 357.2 503.0Q391.1 488.8 421.4 483.4V551.2Q384.7 555.6 350.7 569.3Q316.7 583.0 286.7 605.5Q256.7 628.0 231.8 660.0H188.8Q164.8 629.0 136.7 606.5Q108.6 584.0 75.5 569.8Q42.3 555.6 0.0 551.2Z',
};

export type Shape = keyof typeof SHAPES;

const shape = (name: Shape, x = 0, y = 0, scale = 1) =>
  `<path d="${SHAPES[name]}" transform="translate(${x} ${y}) scale(${scale} ${-scale})" fill="currentColor"/>`;

const svg = (box: [x: number, y: number, width: number, height: number], body: string, name = 'symbol') =>
  `<svg class="${name}" viewBox="${box.join(' ')}" style="aspect-ratio:${box[2]}/${box[3]}" fill="none" aria-hidden="true">${body}</svg>`;

/** Somewhat smaller than on a sheet, so that all fit their buttons. */
const SMALL = 0.72;
const stem = (top: number) => `<path d="M212 -26V${top}" stroke="currentColor" stroke-width="24"/>`;
const note = (head: Shape, flag?: Shape, top = -640) =>
  svg([-10, -660, flag ? 440 : 240, 780], shape(head, 0, 0, SMALL) + stem(top) + (flag ? shape(flag, 200, top, SMALL) : ''));

/** Symbols on the buttons of the sheet editor. */
export const SYMBOLS = {
  '32nd': note('full', 'flag32', -500),
  '16th': note('full', 'flag16'),
  eighth: note('full', 'flag8'),
  quarter: note('full'),
  half: note('half'),
  whole: svg([-10, -660, 330, 780], shape('whole', 0, 0, SMALL)),
  dot: svg([-10, -660, 380, 780], shape('full', 0, 0, SMALL) + stem(-640) + '<circle cx="320" cy="-10" r="40" fill="currentColor"/>'),
  rest: svg([-20, -390, 260, 780], shape('restQuarter', 0, 0, SMALL)),
  sharp: svg([-15, -270, 210, 540], shape('sharp', 0, 0, SMALL), 'symbol sign'),
  flat: svg([-15, -370, 200, 540], shape('flat', 0, 0, SMALL), 'symbol sign'),
  natural: svg([-15, -270, 160, 540], shape('natural', 0, 0, SMALL), 'symbol sign'),
  up: svg([0, 0, 421.4, 660], `<path d="${ARROWS.up}" fill="currentColor"/>`, 'symbol arrow'),
  down: svg([0, 0, 421.4, 660], `<path d="${ARROWS.down}" fill="currentColor"/>`, 'symbol arrow'),
};

const HEADS: Record<string, Shape> = { whole: 'whole', half: 'half' };
const FLAGS: Record<string, Shape> = { eighth: 'flag8', '16th': 'flag16', '32nd': 'flag32' };
const RESTS: Record<string, Shape> = {
  whole: 'restWhole', half: 'restHalf', quarter: 'restQuarter', eighth: 'rest8', '16th': 'rest16', '32nd': 'rest32',
};
const SIGNS: Record<number, Shape> = { [-1]: 'flat', 0: 'natural', 1: 'sharp' };

/** A note or rest as it would be drawn, with 0,0 at the left of its head and the middle of the staff's space. */
export function ghost(type: string, { rest = false, dotted = false, sign = null as number | null, down = false, ledgers = [] as number[] } = {}): string {
  const dot = dotted ? `<circle cx="${rest ? 420 : 460}" cy="-60" r="45" fill="currentColor"/>` : '';
  if (rest) return shape(RESTS[type] ?? 'restQuarter') + dot;
  const head = HEADS[type] ?? 'full';
  const line = (x: number, end: number) => `<path d="M${x} ${down ? 40 : -40}V${end}" stroke="currentColor" stroke-width="30"/>`;
  const flag = FLAGS[type];
  const end = type === '32nd' ? 1060 : 875;
  const stem = type === 'whole' ? '' : down ? line(15, end) : line(300, -end);
  const flags = !flag ? '' : down ? `<g transform="scale(1 -1)">${shape(flag, 0, -end)}</g>` : shape(flag, 285, -end);
  const width = head === 'whole' ? 420 : 314;
  const extra = ledgers.map((y) => `<path d="M-90 ${y}H${width + 90}" stroke="currentColor" stroke-width="32"/>`).join('');
  return extra + shape(head) + stem + flags + dot + (sign === null ? '' : shape(SIGNS[sign], -260));
}
