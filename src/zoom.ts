/**
 * Sizes on the page follow the window's width, which the browser reports as
 * smaller the more the page is zoomed in. Left alone the two cancel out, and
 * zooming changes nothing but the sheet. So find the zoom and count it in.
 */
const LEVELS = [0.25, 0.3, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.2, 1.25, 1.33, 1.5, 1.7, 1.75, 2, 2.4, 2.5, 3, 4, 5];
const SCREENS = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3];

const near = (list: number[], value: number) => list.find((x) => Math.abs(value / x - 1) < 0.025);

/**
 * @param outer width of the browser's window, which zooming leaves alone
 * @param inner width of the page
 * @param density screen pixels in one pixel of the page: the screen's own times the zoom
 */
export function zoomOf(outer: number, inner: number, density: number): number {
  const level = near(LEVELS, outer / inner);
  // A panel beside the page also makes it narrower, but leaves the density as it was.
  if (level && near(SCREENS, density / level)) return level;
  return density < 1.5 && !near(SCREENS, density) ? (near(LEVELS, density) ?? 1) : 1;
}

/** Widths, in rem, below which style.css rearranges the page. */
const STEPS = [190, 156, 128, 116, 81, 56];

export function fitToWindow() {
  const root = document.documentElement;
  // Tablets and phones zoom by magnifying, which needs no help.
  const desktop = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const zoom = desktop ? zoomOf(outerWidth, innerWidth, devicePixelRatio) : 1;
  root.style.setProperty('--zoom', String(zoom));
  // Not innerWidth: on a phone that grows with whatever hangs over the edge while the page loads.
  const width = root.clientWidth / parseFloat(getComputedStyle(root).fontSize);
  root.dataset.narrow = STEPS.filter((step) => width <= step).join(' ');
  root.dataset.wide = [240, 300].filter((step) => width >= step).join(' ');
}
