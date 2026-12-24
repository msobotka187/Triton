/** Linux always lists this one, with no piano behind it. */
const NO_PIANO = /midi through/i;
/** Drums and rhythms of a keyboard play on this channel, counted from 0. */
const DRUMS = 9;
/** The number of the sustain pedal among a piano's controls. */
const PEDAL = 64;

/** A key that was struck, with its strength from 0 to 1. */
type Strike = { midi: number; strength: number };
/** Keys that were let go, and those that stop ringing: the pedal can hold them longer. */
type Release = { released: number[]; damped: number[] };

/** Finds the keys struck among everything else a piano sends. */
export class KeyReader {
  private readonly down = new Set<number>();
  /** Let go, but still ringing because of the pedal. */
  private readonly ringing = new Set<number>();
  private pedal = false;

  /** What this message does to the keys, or null if nothing. */
  read([status, midi, velocity]: ArrayLike<number> & Iterable<number>): Strike | Release | null {
    const kind = status & 0xf0;
    if ((status & 0x0f) === DRUMS) return null;
    if (kind === 0xb0 && midi === PEDAL) {
      this.pedal = velocity >= 64;
      return this.pedal ? null : this.release([]);
    }
    if (kind !== 0x80 && kind !== 0x90) return null;
    // Many pianos let go of a key by striking it with no strength.
    if (kind === 0x80 || velocity === 0) {
      if (!this.down.delete(midi)) return null;
      return this.release([midi]);
    }
    // With two voices on, a piano sends each key twice.
    if (this.down.has(midi)) return null;
    this.down.add(midi);
    this.ringing.delete(midi);
    return { midi, strength: velocity / 127 };
  }

  /** Let go of everything, as when the cable is pulled out. */
  reset(): Release | null {
    this.pedal = false;
    const released = [...this.down];
    this.down.clear();
    return this.release(released);
  }

  private release(released: number[]): Release | null {
    for (const midi of released) this.ringing.add(midi);
    const damped = this.pedal ? [] : [...this.ringing];
    if (!this.pedal) this.ringing.clear();
    return released.length || damped.length ? { released, damped } : null;
  }

  get idle(): boolean {
    return this.down.size === 0;
  }
}

/**
 * Listen to the keys of a piano connected by USB. Returns a function that stops
 * it, or null if there is no such piano or the browser cannot or may not tell.
 */
export async function openKeys(events: {
  onKey: (midi: number, strength: number) => void;
  onReleased: (keys: number[]) => void;
  onDamped: (keys: number[]) => void;
  onLevel: (level: number) => void;
  onLost: () => void;
}): Promise<(() => void) | null> {
  const access = await navigator.requestMIDIAccess?.().catch(() => null);
  if (!access) return null;
  const pianos = () =>
    [...access.inputs.values()].filter((input) => input.state === 'connected' && !NO_PIANO.test(input.name ?? ''));
  // Firefox looks for newly connected ones only when asked, and finds them a moment later.
  for (let tries = 0; !pianos().length; tries++) {
    if (tries === 5) return null;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  const reader = new KeyReader();
  /** Those listened to. One that is unplugged leaves the list but works again when it is back. */
  const heard = new Set<MIDIInput>();
  const letGo = ({ released, damped }: Release) => {
    if (damped.length) events.onDamped(damped);
    if (released.length) events.onReleased(released);
  };
  const listen = () => {
    for (const input of pianos()) {
      heard.add(input);
      input.onmidimessage = ({ data }) => {
        const change = data && reader.read(data);
        if (change && 'midi' in change) {
          events.onKey(change.midi, change.strength);
          events.onLevel(change.strength);
          return;
        }
        if (change) letGo(change);
        if (reader.idle) events.onLevel(0);
      };
    }
  };
  const stop = () => {
    access.onstatechange = null;
    for (const input of heard) {
      input.onmidimessage = null;
      // Left open, Firefox would not hear it again after the cable was out.
      void input.close().catch(() => {});
    }
    const left = reader.reset();
    if (left) letGo(left);
    events.onLevel(0);
  };
  listen();
  access.onstatechange = () => {
    if (pianos().length) listen();
    else {
      stop();
      events.onLost();
    }
  };
  return stop;
}
