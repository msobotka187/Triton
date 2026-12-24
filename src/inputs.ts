/** How a real piano reaches the app. */
export const SOURCES = ['microphone', 'cable'] as const;
export type Source = (typeof SOURCES)[number];

type Input = Pick<MediaDeviceInfo, 'deviceId' | 'label'>;

const LINE_IN = /\bline\b/i;
const NEVER_A_CABLE = /monitor of|webcam|camera|kamera|bluetooth|hands.?free|headset|airpods|iphone|ipad/i;
const MICROPHONE = /mi[ck]/i;
const PLUGGED_IN = /usb|interface|codec|guitar/i;
const BUILT_IN = /built.?in|internal|integrated|macbook|realtek|array|sof-|hda|dmic/i;

/** How likely a cable is behind an input: 2 for sure, 1 perhaps, 0 no. Browsers tell nothing but its name. */
function cableRank(label: string): 0 | 1 | 2 {
  if (LINE_IN.test(label)) return 2;
  if (NEVER_A_CABLE.test(label)) return 0;
  // Windows calls a plain adapter a “Microphone (USB Audio Device)”, and a real USB microphone too.
  if (PLUGGED_IN.test(label)) return MICROPHONE.test(label) ? 1 : 2;
  return BUILT_IN.test(label) ? 0 : 1;
}

/**
 * Choose the input to listen to. `current` is the one the browser or the player
 * chose, and it stays if it is as good as any. Null if there is no cable.
 */
export function pickInput<T extends Input>(inputs: readonly T[], source: Source, current: Input): T | Input | null {
  // Chrome lists the usual input again under these names.
  const real = inputs.filter((i) => i.deviceId !== 'default' && i.deviceId !== 'communications');
  const rank = cableRank(current.label);
  if (source === 'microphone') {
    // A cable that is plugged in often becomes the usual input.
    if (rank < 2) return current;
    return real.find((i) => cableRank(i.label) === 0 && !/monitor of/i.test(i.label)) ?? current;
  }
  const best = real.reduce<Input>((a, b) => (cableRank(b.label) > cableRank(a.label) ? b : a), current);
  return cableRank(best.label) ? best : null;
}
