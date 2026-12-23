import { describe, expect, it } from 'vitest';
import { zoomOf } from '../src/zoom';

/** A window `width` wide on a screen of the given density, zoomed. */
const zoomed = (width: number, screen: number, zoom: number) => zoomOf(width, Math.round(width / zoom), screen * zoom);

describe('finding the zoom', () => {
  it('reads every step a browser offers, on common screens', () => {
    for (const screen of [1, 1.25, 1.5, 2]) {
      for (const width of [1280, 1366, 1920, 2560]) {
        for (const zoom of [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.33, 1.5, 1.75, 2]) {
          expect(zoomed(width, screen, zoom), `${width} ${screen} ${zoom}`).toBeCloseTo(zoom, 5);
        }
      }
    }
  });
  it('is not fooled by a panel beside the page', () => {
    expect(zoomOf(1920, 1280, 1)).toBe(1);
    expect(zoomOf(1920, 1536, 1)).toBe(1);
    expect(zoomOf(1920, 960, 1.5)).toBe(1);
  });
  it('still sees the zoom with a panel open, on a plain screen', () => {
    expect(zoomOf(1920, 1200, 1.1)).toBe(1.1);
    expect(zoomOf(1920, 1700, 0.8)).toBe(0.8);
  });
  it('takes no zoom where the browser does not tell', () => {
    expect(zoomOf(0, 1180, 2)).toBe(1);
  });
});
