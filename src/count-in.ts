/** The clicks before a performance, and the tiles that count them. */
import type { Click, Pulse } from './metronome';

/** Differences in time that are only rounding, in quarter notes. */
const NOTHING = 0.001;

export interface Count extends Click {
  /** Its place in the measure, from 1. */
  number: number;
}

/**
 * One measure of clicks before a place, in step with the bar it is in. More if
 * it begins within a bar, or the bar is a pickup.
 *
 * @param bars where every bar starts, in quarter notes
 */
export function countInto(place: number, bars: readonly number[], pulse: Pick<Pulse, 'beat' | 'bar'>): Count[] {
  const at = Math.max(0, bars.findLastIndex((start) => start <= place + NOTHING));
  const length = (bars[at + 1] ?? Infinity) - bars[at];
  const missing = at === 0 && length < pulse.bar - NOTHING ? pulse.bar - length : 0;
  const start = bars[at] - missing - pulse.bar;
  const beats = Math.max(1, Math.round(pulse.bar / pulse.beat));
  const clicks: Count[] = [];
  for (let n = 0; start + n * pulse.beat < place - NOTHING; n++) {
    clicks.push({ at: start + n * pulse.beat, stressed: n % beats === 0, number: (n % beats) + 1 });
  }
  return clicks;
}

/** Show the numbers up to `beats`, with this one lit. */
export function showCount(host: HTMLElement, count: number, beats: number) {
  host.hidden = false;
  host.replaceChildren(
    ...Array.from({ length: beats }, (_, i) => {
      const tile = document.createElement('span');
      tile.textContent = String(i + 1);
      tile.className = i + 1 < count ? 'is-past' : i + 1 === count ? 'is-now' : '';
      return tile;
    }),
  );
}
