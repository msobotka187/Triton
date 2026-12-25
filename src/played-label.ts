const arrow = (path: string) =>
  `<svg class="off" viewBox="0 0 26 16" aria-hidden="true"><path d="${path}" /></svg>`;
const ARROWS = { early: arrow('M24 8H3M10 2L3 8L10 14'), late: arrow('M2 8H23M16 2L23 8L16 14') };

/** What stands under a note: the names of what was struck instead, and an arrow if it was early or late. */
export function playedLabel(played: readonly string[], off?: 'early' | 'late'): HTMLElement {
  const label = document.createElement('span');
  label.className = 'played';
  label.append(...played.flatMap((name, i) => (i ? [document.createElement('br'), name] : [name])));
  if (off) label.insertAdjacentHTML('beforeend', ARROWS[off]);
  return label;
}
