import { describe, expect, it } from 'vitest';
import { pickInput } from '../src/inputs';

const input = (label: string) => ({ deviceId: label, label });
const pick = (source: 'microphone' | 'cable', [current, ...others]: string[]) =>
  pickInput([{ deviceId: 'default', label: current }, ...[current, ...others].map(input)], source, input(current))?.label;

const LAPTOP = 'sof-hda-dsp Digital Microphone';

describe('picking an input', () => {
  it.each([
    [LAPTOP, 'Monitor of USB Audio Device Analog Stereo', 'USB Audio Device Mono'],
    ['HD Webcam: USB Audio', LAPTOP, 'USB Audio CODEC Analog Stereo'],
    ['iPad Microphone', 'USB Audio Device'],
    ['Microphone Array (Realtek(R) Audio)', 'Microphone (USB Audio Device)'],
    ['Microphone Array (Realtek(R) Audio)', 'Line In (Realtek(R) Audio)'],
    ['MacBook Pro Microphone', 'AirPods Pro', 'iRig'],
  ])('finds the cable next to %s', (...labels) => expect(pick('cable', labels)).toBe(labels.at(-1)));

  it('prefers a sure cable to a USB microphone', () => {
    expect(pick('cable', ['Blue Yeti USB Microphone', 'USB Audio CODEC'])).toBe('USB Audio CODEC');
  });

  it('says when there is no cable', () => {
    for (const labels of [[LAPTOP], ['HD Webcam', 'Monitor of USB Audio'], ['AirPods Pro', 'iPhone Microphone']]) {
      expect(pick('cable', labels)).toBeUndefined();
    }
  });

  it('keeps the microphone that was chosen, unless that is the cable', () => {
    expect(pick('microphone', [LAPTOP, 'USB Audio Device'])).toBe(LAPTOP);
    expect(pick('microphone', ['Blue Yeti USB Microphone', LAPTOP])).toBe('Blue Yeti USB Microphone');
    expect(pick('microphone', ['USB Audio Device', 'Monitor of HDMI', LAPTOP])).toBe(LAPTOP);
    expect(pick('microphone', ['USB Audio Device'])).toBe('USB Audio Device');
  });
});
