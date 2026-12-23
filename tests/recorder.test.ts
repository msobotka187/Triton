import { describe, expect, it } from 'vitest';
import { Recorder, type RecordingLog } from '../src/recorder';

const about = { date: '', song: 'twinkle', key: 'C-major', tempo: 90, metronome: false, device: 'Test – ♯', notes: [{ midi: 60 }] };
const heard = { midi: 60, pitch: 60.1, tone: [1, 0, 0, 0], loudness: -20 };

/** The parts of a WAV file by name. */
async function open(file: Blob) {
  const data = new DataView(await file.arrayBuffer());
  const name = (at: number) => String.fromCharCode(...new Uint8Array(data.buffer, at, 4));
  expect([name(0), name(8), data.getUint32(4, true)]).toEqual(['RIFF', 'WAVE', data.byteLength - 8]);
  const parts = new Map<string, DataView>();
  for (let at = 12; at < data.byteLength; at += 8 + data.getUint32(at + 4, true)) {
    parts.set(name(at), new DataView(data.buffer, at + 8, data.getUint32(at + 4, true)));
  }
  return { parts, log: JSON.parse(new TextDecoder().decode(parts.get('trtn'))) as RecordingLog };
}

describe('recorder', () => {
  it('writes the sound as a WAV file', async () => {
    const recorder = new Recorder(48000, about);
    recorder.addSound(Float32Array.of(0, 0.5, -1, 3), 60, false);
    const { parts } = await open(recorder.finish());
    const format = parts.get('fmt ')!;
    expect([format.getUint16(0, true), format.getUint16(2, true), format.getUint32(4, true)]).toEqual([1, 1, 48000]);
    const sound = parts.get('data')!;
    expect([0, 1, 2, 3].map((i) => sound.getInt16(i * 2, true))).toEqual([0, 16383, -32767, 32767]);
  });

  it('notes what was asked for, heard and ignored, and when', async () => {
    const recorder = new Recorder(1000, about);
    const second = new Float32Array(1000);
    recorder.addSound(second, 60, false);
    recorder.addNote(heard, 60);
    recorder.addSound(second, 62, false);
    recorder.addNote(heard, 62);
    recorder.addSound(second, 62, true);
    recorder.addSound(second, 62, true);
    recorder.addSound(second, undefined, false);
    recorder.addNote(heard, undefined);
    const { log } = await open(recorder.finish());
    expect(log).toMatchObject(about);
    expect(log.asked).toEqual([{ time: 0, midi: 60 }, { time: 1, midi: 62 }, { time: 4, midi: null }]);
    expect(log.heard.map((h) => [h.time, h.midi, h.right])).toEqual([[1, 60, true], [2, 60, false], [5, 60, null]]);
    expect(log.ignored).toEqual([{ from: 2, to: 4 }]);
  });

  it('is full after five minutes', () => {
    const recorder = new Recorder(10, about);
    recorder.addSound(new Float32Array(2999), 60, false);
    expect(recorder.full).toBe(false);
    recorder.addSound(new Float32Array(1), 60, false);
    expect(recorder.full).toBe(true);
  });
});
