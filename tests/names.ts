/** Independent note-name parser, so tests do not lean on the code under test. */
export function midi(name: string): number {
  const match = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!match) throw new Error(`Bad note name ${name}`);
  const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const shift = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  return base[match[1]] + shift + 12 * (Number(match[3]) + 1);
}
