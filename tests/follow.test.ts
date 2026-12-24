import { describe, expect, it } from 'vitest';
import { Corrector, Listener, spot, type Chord, type Follower } from '../src/follow';

const TUNE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76];
const single = (keys: readonly number[]): Chord[] => keys.map((key) => [key]);
/** Every key half a second after the last; those in a list together. */
function play(follower: Follower, keys: (number | number[])[]) {
  keys.forEach((group, i) => [group].flat().forEach((key, n) => follower.strike(key, i * 500 + n * 10)));
  return follower;
}
/** Right as +, wrong as -, not reached as a dot. One group for each chord. */
const trail = ({ marks }: Follower, chords: readonly Chord[]) =>
  chords
    .map((chord, i) => chord.map((key) => ({ true: '+', false: '-', none: '.' })[`${marks.get(spot(i, key))?.right ?? 'none'}`]).join(''))
    .join(chords.some((chord) => chord.length > 1) ? ' ' : '');
const free = (keys: (number | number[])[], chords = single(TUNE), start = 0) =>
  trail(play(new Listener(chords, start), keys), chords);

describe('correcting', () => {
  it('waits for the right key', () => {
    const follower = new Corrector(single(TUNE), 0);
    expect(follower.strike(60)).toBe(0);
    expect(follower.strike(61)).toBeNull();
    expect(follower.strike(64)).toBeNull();
    expect(follower.next).toEqual({ chord: 1, keys: [62] });
    expect(follower.strike(62)).toBe(1);
    expect(follower.next?.chord).toBe(2);
  });

  it('remembers the first wrong key', () => {
    const follower = play(new Corrector(single(TUNE), 0), [60, 61, 63, 61, 62, 64]);
    expect(trail(follower, single(TUNE))).toBe('+-+.......');
    expect(follower.marks.get('1:62')).toEqual({ right: false, played: 61 });
  });

  it('takes the keys of a chord in any order', () => {
    const chords = [[48, 60, 64], [50]];
    const follower = new Corrector(chords, 0);
    expect([64, 48, 64, 61].map((key) => follower.strike(key))).toEqual([0, 0, 0, null]);
    expect(follower.next).toEqual({ chord: 0, keys: [60] });
    expect(trail(follower, chords)).toBe('+-+ .');
    follower.strike(60);
    // Corrected, but still red: the first attempt counts.
    expect(trail(follower, chords)).toBe('+-+ .');
    follower.strike(50);
    expect(follower.next).toBeNull();
    expect(follower.strike(50)).toBeNull();
  });
});

describe('free play', () => {
  it('marks what is right', () => {
    expect(free(TUNE)).toBe('++++++++++');
    expect(free(TUNE.slice(0, 4))).toBe('++++......');
    expect(play(new Listener(single(TUNE), 0), TUNE).next).toBeNull();
  });

  it('goes on after a wrong key', () => {
    const follower = play(new Listener(single(TUNE), 0), [60, 62, 63]);
    expect(trail(follower, single(TUNE))).toBe('++-.......');
    expect(follower.next?.chord).toBe(3);
    expect(free([60, 62, 63, 65, 67])).toBe('++-++.....');
  });

  it('tells what was played instead, but not for a note left out', () => {
    const { marks } = play(new Listener(single(TUNE), 0), [60, 63, 64, 67, 69, 71]);
    expect(marks.get('1:62')).toEqual({ right: false, played: 63 });
    expect(marks.get('3:65')).toEqual({ right: false });
  });

  it('is not shifted by a note left out', () => {
    expect(free([60, 62, 65, 67, 69, 71])).toBe('++-++++...');
    expect(free([60, 65, 67, 69, 71, 72])).toBe('+--+++++..');
  });

  it('is not shifted by a note too many', () => {
    expect(free([60, 62, 61, 64, 65, 67])).toBe('+++++.....');
    expect(free([60, 62, 62, 64, 65])).toBe('++++......');
    expect(free([60, 62, 61, 63, 64, 65, 67])).toBe('+++++.....');
  });

  it('finds the place after a longer gap', () => {
    const long = Array.from({ length: 30 }, (_, i) => [40 + ((i * 7) % 30)]);
    expect(free([...long.slice(0, 5), ...long.slice(10, 17)], long)).toBe('+++++-----+++++++' + '.'.repeat(13));
    // A part left out on purpose is not a mistake.
    expect(free([...long.slice(0, 5), ...long.slice(15, 22)], long)).toBe('+++++..........+++++++' + '.'.repeat(8));
  });

  it('copes with both, more than once', () => {
    expect(free([60, 61, 62, 65, 67, 68, 71, 72, 72, 74, 76])).toBe('++-++-++++');
  });

  it('finds a passage that is played again', () => {
    const follower = play(new Listener(single(TUNE), 0), [60, 62, 64, 65, 67, 69, 60, 62, 64, 65, 67]);
    expect(follower.next?.chord).toBe(5);
    expect(trail(follower, single(TUNE))).toBe('++++++....');
  });

  it('starts where it is told', () => {
    expect(free([67, 69, 70, 72], single(TUNE), 4)).toBe('....++-+..');
  });

  const chords = [[48, 64, 67], [55], [48, 65], [55], [48, 64, 67], [55], [43, 62, 65]];

  it('marks single notes of chords', () => {
    expect(free([[48, 64, 67], 55, [48, 65]], chords)).toBe('+++ + ++ . ... . ...');
    expect(free([[48, 64], 55, [48, 66], 55, [67, 64, 48]], chords)).toBe('++- + +- + +++ . ...');
  });

  it('matches wrong keys of a chord to the nearest notes', () => {
    const { marks } = play(new Listener(chords, 0), [[49, 64, 68], 55]);
    expect([marks.get('0:48'), marks.get('0:67')]).toEqual([
      { right: false, played: 49 },
      { right: false, played: 68 },
    ]);
  });

  it('keeps the place when only the melody is played', () => {
    const full = [[48, 64, 67], [55, 65], [48, 65], [55, 67], [48, 64, 67]];
    const follower = play(new Listener(full, 0), [67, 65, 65, 67, 67]);
    expect(trail(follower, full)).toBe('--+ -+ -+ -+ ..+');
  });

  it('allows hands that are not quite together', () => {
    expect(free([48, 64, 55, 67, 48, 65], chords)).toBe('+++ + ++ . ... . ...');
  });

  it('never doubts someone who plays it all right', () => {
    const long = Array.from({ length: 400 }, (_, i) => [40 + ((i * 7) % 12), 60 + ((i * 5) % 7), 70 + (i % 3)]);
    const follower = new Listener(long, 0);
    for (const [i, chord] of long.entries()) {
      for (const [n, key] of chord.entries()) expect(follower.strike(key, i * 120 + n * 15)).toBe(i);
      expect(follower.next?.chord).toBe(i + 1 < long.length ? i + 1 : undefined);
    }
    expect(new Set([...follower.marks.values()].map(({ right }) => right))).toEqual(new Set([true]));
  });

  it('is quick in long sheets', () => {
    const long = Array.from({ length: 3000 }, (_, i) => [40 + ((i * 7) % 40), 50 + ((i * 11) % 30)]);
    const follower = new Listener(long, 0);
    const begun = performance.now();
    for (let i = 0; i < 300; i++) {
      follower.strike(long[i][0], i * 100);
      void follower.marks;
    }
    expect((performance.now() - begun) / 300).toBeLessThan(5);
  });
});
