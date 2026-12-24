import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGES, STRINGS } from '../src/i18n';
import { pictureOf } from '../src/piano-pictures';
import { KINDS, Pianos } from '../src/pianos';

const calibration = (offset = 0) => ({
  keys: [57, 58, 59, 60, 61].map((midi) => ({ midi, pitch: midi + offset, tone: [1, 0, 0, 0], loudness: -40 })),
});

describe('saved pianos', () => {
  let kept: Record<string, string>;
  beforeEach(() => {
    kept = {};
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept[key] ?? null,
      setItem: (key: string, value: string) => (kept[key] = value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts with one piano that is not calibrated', () => {
    const { list, chosen } = new Pianos();
    expect(list).toHaveLength(1);
    expect(chosen.calibration).toBeUndefined();
  });

  it('takes over the calibration from before there were several', () => {
    kept['piano-calibration'] = JSON.stringify(calibration());
    expect(new Pianos().chosen.calibration).toEqual(calibration());
    // It stays with that piano when another one is added.
    new Pianos().add('Roland', 'digital', 'microphone');
    const pianos = new Pianos();
    expect(pianos.chosen).toMatchObject({ name: 'Roland', kind: 'digital', calibration: undefined });
    expect(pianos.list[0].calibration).toEqual(calibration());
  });

  it('keeps a calibration for each piano, and which one is chosen', () => {
    const pianos = new Pianos();
    pianos.calibrate(calibration(-0.2));
    pianos.add(' Electric ', 'stage', 'microphone');
    pianos.calibrate(calibration(0));
    pianos.choose('first');

    const again = new Pianos();
    expect(again.chosen.id).toBe('first');
    expect(again.chosen.calibration).toEqual(calibration(-0.2));
    expect(again.list[1]).toMatchObject({ name: 'Electric', kind: 'stage', calibration: calibration(0) });
    again.change(again.list[1].id, 'Upstairs', 'keyboard', 'microphone');
    expect(new Pianos().list[1]).toMatchObject({ name: 'Upstairs', kind: 'keyboard', calibration: calibration(0) });
  });

  it('keeps a calibration for the microphone and one for the cable', () => {
    const pianos = new Pianos();
    pianos.calibrate(calibration(-0.2));
    pianos.change('first', '', 'upright', 'cable');
    expect(new Pianos().chosen).toMatchObject({ source: 'cable', calibration: undefined, calibrated: undefined });
    pianos.calibrate(calibration(0));
    pianos.change('first', 'Home', 'upright', 'cable');
    expect(new Pianos().chosen.calibration).toEqual(calibration(0));
    pianos.change('first', '', 'upright', 'microphone');
    const again = new Pianos();
    expect(again.chosen).toMatchObject({ source: 'microphone', calibration: calibration(-0.2) });
    expect(again.chosen.calibrated).toBeDefined();
    again.change('first', '', 'upright', 'cable');
    expect(new Pianos().chosen.calibration).toEqual(calibration(0));
  });

  it('removes a piano, but never the last', () => {
    const pianos = new Pianos();
    pianos.add('', 'grand', 'microphone');
    pianos.remove(pianos.chosen.id);
    expect(pianos.chosen.id).toBe('first');
    pianos.remove('first');
    expect(new Pianos().list).toHaveLength(1);
  });

  it('gives every piano its own id, also after one was removed', () => {
    const pianos = new Pianos();
    for (const name of ['a', 'b']) pianos.add(name, 'grand', 'microphone');
    pianos.remove(pianos.list[1].id);
    pianos.add('c', 'grand', 'microphone');
    expect(new Set(pianos.list.map((p) => p.id)).size).toBe(3);
  });

  it('ignores damaged storage', () => {
    for (const bad of ['nonsense', '{}', '[]', 'null', '{"pianos":[]}', '{"pianos":[null,1,{"id":2}]}']) {
      kept = { 'triton-pianos': bad, 'piano-calibration': bad };
      expect(new Pianos().chosen, bad).toMatchObject({ id: 'first', calibration: undefined });
    }
    kept = { 'triton-pianos': '{"chosen":"x","pianos":[{"id":"x","kind":"tuba","calibration":{"keys":[1,2,3,4,5]}}]}' };
    expect(new Pianos().chosen).toEqual({ id: 'x', name: '', kind: 'upright', source: 'microphone' });
  });

  it('works until the page closes when storage is off', () => {
    vi.stubGlobal('localStorage', undefined);
    const pianos = new Pianos();
    pianos.add('Electric', 'digital', 'microphone');
    expect(pianos.chosen.name).toBe('Electric');
  });
});

it('has a picture and a different name for each kind of piano', () => {
  expect(new Set(KINDS.map(pictureOf)).size).toBe(KINDS.length);
  for (const language of LANGUAGES) {
    expect(new Set(Object.values(STRINGS[language].kinds)).size, language).toBe(KINDS.length);
  }
});
