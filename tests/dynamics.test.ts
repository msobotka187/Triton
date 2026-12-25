import { describe, expect, it } from 'vitest';
import { volumesOf } from '../src/dynamics';

const C = '<note xml:id="right" />';
const measure = (marks = '') =>
  `<measure xml:id="m" n="1"><staff n="1">${C}</staff><staff n="2"><note xml:id="left" /></staff>${marks}</measure>`;
const dynam = (text: string, tstamp = 1, staff = 1) => `<dynam staff="${staff}" tstamp="${tstamp}">${text}</dynam>`;
const hairpin = (form: string, from: number, to: string, staff = 1) =>
  `<hairpin staff="${staff}" tstamp="${from}" tstamp2="${to}" form="${form}" />`;

/** The level, out of 127, at these places: bar and quarter notes. */
function levels(measures: string[], places: [number, number][], id = 'right') {
  const volume = volumesOf(measures.join(''), measures.map(() => [4, 4]));
  return places.map(([bar, at]) => Math.round(volume(id, bar, at) * 127));
}

describe('volume marks', () => {
  it('leaves a sheet without any as loud as ever', () => {
    expect(levels([measure()], [[0, 0]])).toEqual([127]);
  });

  it('lasts from each mark to the next, and starts at mf', () => {
    const sheet = [measure(dynam('p', 3)), measure(), measure(dynam('ff'))];
    expect(levels(sheet, [[0, 0], [0, 1.5], [0, 2], [1, 3], [2, 0]])).toEqual([80, 80, 49, 49, 112]);
  });

  it('counts for both hands unless the other has its own', () => {
    const sheet = [measure(dynam('f') + dynam('p', 1, 2)), measure(dynam('pp', 1, 2))];
    expect(levels(sheet, [[0, 0], [1, 0]])).toEqual([96, 33]);
    expect(levels(sheet, [[0, 0], [1, 0]], 'left')).toEqual([49, 33]);
  });

  it('grows along a line up to the mark after it', () => {
    const sheet = [measure(dynam('p') + hairpin('cres', 1, '0m+4')), measure(dynam('f'))];
    expect(levels(sheet, [[0, 0], [0, 1.5], [0, 3], [1, 0]])).toEqual([49, 73, 96, 96]);
  });

  it('goes one step if no mark follows, and stays there', () => {
    const sheet = [measure(dynam('f') + hairpin('dim', 1, '1m+1')), measure(), measure(), measure(dynam('ff'))];
    expect(levels(sheet, [[0, 0], [0, 2], [1, 0], [2, 3], [3, 0]])).toEqual([96, 88, 80, 80, 112]);
  });

  it('reads words such as cresc., with or without an end', () => {
    const until = `<dir staff="1" tstamp="1" tstamp2="0m+5"><rend>molto cresc.</rend></dir>`;
    expect(levels([measure(dynam('p') + until), measure()], [[0, 2], [1, 0]])).toEqual([57, 65]);
    const open = [measure(dynam('f') + dynam('<rend>decresc.</rend>')), measure(), measure(dynam('p'))];
    expect(levels(open, [[0, 0], [1, 0], [2, 0]])).toEqual([96, 73, 49]);
  });

  it('plays only the note itself louder at an accent', () => {
    expect(levels([measure(dynam('p') + dynam('sfz', 3))], [[0, 1], [0, 2], [0, 3]])).toEqual([49, 73, 49]);
    expect(levels([measure(dynam('fp'))], [[0, 1]])).toEqual([49]);
  });
});
