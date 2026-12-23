/** The keys of a full piano, A0 to C8. */
const KEYS = 88;
const WHITE_KEYS = 52;

const isBlack = (key: number) => [1, 4, 6, 9, 11].includes(key % 12);

/** The white key at a share of the way along the piano: 0 is the lowest, 51 the highest. */
export const keyAt = (share: number) => Math.round(Math.max(0, Math.min(1, share)) * (WHITE_KEYS - 1));

/** Each key's place along the piano, in widths of a white key. */
export function layKeys() {
  let white = 0;
  return Array.from({ length: KEYS }, (_, key) =>
    isBlack(key) ? { black: true, from: white - 0.3, size: 0.6 } : { black: false, from: white++, size: 1 },
  );
}

/**
 * The page's scroll bar: a piano standing on its low end, seen by a player who
 * faces the edge of the window. The key you have scrolled to is held down.
 */
export function makeKeyBar(bar: HTMLElement) {
  const page = document.scrollingElement!;
  const keys = layKeys().map(({ black, from, size }) => {
    const key = document.createElement('i');
    if (black) key.className = 'is-black';
    key.style.top = `${(from / WHITE_KEYS) * 100}%`;
    key.style.height = `${(size / WHITE_KEYS) * 100}%`;
    return key;
  });
  bar.append(...keys);

  // Only white keys are held: a black one would be too small to find.
  const white = keys.filter((key) => !key.className);
  let held = white[0];
  const update = () => {
    const room = page.scrollHeight - page.clientHeight;
    bar.hidden = room < 2;
    held.classList.remove('is-held');
    held = white[keyAt(room > 0 ? page.scrollTop / room : 0)];
    held.classList.add('is-held');
  };
  document.addEventListener('scroll', update, { passive: true });
  const watch = new ResizeObserver(update);
  watch.observe(page);
  watch.observe(document.body);

  const goTo = ({ clientY }: PointerEvent) => {
    const { top, height } = bar.getBoundingClientRect();
    page.scrollTop = ((clientY - top) / height) * (page.scrollHeight - page.clientHeight);
  };
  bar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault(); // keeps the keyboard's place, and selects no text
    bar.setPointerCapture(event.pointerId);
    goTo(event);
  });
  bar.addEventListener('pointermove', (event) => {
    if (bar.hasPointerCapture(event.pointerId)) goTo(event);
  });
}
