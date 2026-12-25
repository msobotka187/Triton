/** Play and pause from the keyboard, as with a video: with the space bar, or with the play key that many keyboards have. */

export interface Player {
  readonly playing: boolean;
  play(): void;
  pause(): void;
}

/** What browsers call the keys. The last three seldom arrive as keys, see `PlayKey`. */
const KEYS = [' ', 'Pause', 'MediaPlayPause', 'MediaPlay', 'MediaPause'];

/** `player` gives what there is to play now, if anything. */
export function listenToKeys(player: () => Player | null) {
  /** Whether the player came to the focused button with the keyboard. The space bar then presses it, as everywhere. */
  let tabbed = false;
  let handled = '';
  document.addEventListener('pointerdown', () => (tabbed = false), { capture: true });
  document.addEventListener(
    'keydown',
    (event) => {
      const { key, target, ctrlKey, metaKey, altKey } = event;
      if (key === 'Tab') tabbed = true;
      if (!KEYS.includes(key) || ctrlKey || metaKey || altKey) return;
      const place = target as Element;
      if (document.querySelector('dialog[open]')) return;
      if (key === ' ' && place.closest(tabbed ? 'input, button, a, .roll' : 'input, .roll')) return;
      const now = player();
      if (!now) return;
      event.preventDefault();
      handled = key;
      if (event.repeat) return;
      if (now.playing) now.pause();
      else now.play();
    },
    { capture: true },
  );
  // Some browsers press a button only when the key comes up.
  document.addEventListener(
    'keyup',
    (event) => {
      if (event.key !== handled) return;
      handled = '';
      event.preventDefault();
    },
    { capture: true },
  );
}

/**
 * The system keeps the play key to itself and hands it to whatever played last.
 * Browsers only count sound files as playing, not sound made on the page, so
 * a silent one plays along.
 */
export class PlayKey {
  private file: HTMLAudioElement | null = null;

  /** `press` is told which of the buttons beside play and pause was used there. */
  constructor(
    private readonly player: () => Player | null,
    private readonly press: (button: 'restart' | 'forward' | 'backward') => void,
  ) {}

  show(playing: boolean, title: string, artist: string) {
    if (!('mediaSession' in navigator)) return;
    if (playing) this.file ??= this.start();
    if (!this.file) return;
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    this.name(title, artist);
    if (playing) void this.file.play().catch(() => {}); // the song plays all the same
    else this.file.pause();
  }

  /** What the system shows, which may be another song before anything plays. */
  name(title: string, artist: string) {
    if (this.file) navigator.mediaSession.metadata = new MediaMetadata({ title, artist });
  }

  /** There is nothing left to play, so the key is free for others. */
  leave() {
    if (!this.file) return;
    this.file.pause();
    URL.revokeObjectURL(this.file.src);
    this.file.removeAttribute('src');
    this.file.load();
    this.file = null;
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
    for (const action of Object.keys(this.actions)) navigator.mediaSession.setActionHandler(action as MediaSessionAction, null);
  }

  private readonly actions: Partial<Record<MediaSessionAction, () => void>> = {
    play: () => this.player()?.play(),
    pause: () => this.player()?.pause(),
    stop: () => this.press('restart'),
    nexttrack: () => this.press('forward'),
    previoustrack: () => this.press('backward'),
  };

  private start(): HTMLAudioElement {
    for (const [action, act] of Object.entries(this.actions)) {
      navigator.mediaSession.setActionHandler(action as MediaSessionAction, act);
    }
    const file = new Audio(URL.createObjectURL(silence()));
    file.loop = true;
    return file;
  }
}

/** Browsers leave out sounds of less than five seconds. */
const SECONDS = 10;
const RATE = 8000;

function silence(): Blob {
  const size = SECONDS * RATE;
  const head = new DataView(new ArrayBuffer(44));
  const text = (at: number, letters: string) => [...letters].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  head.setUint32(4, 36 + size, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); // plain samples
  head.setUint16(22, 1, true); // one channel
  head.setUint32(24, RATE, true);
  head.setUint32(28, RATE, true);
  head.setUint16(32, 1, true);
  head.setUint16(34, 8, true); // bits, of which 128 is the middle
  text(36, 'data');
  head.setUint32(40, size, true);
  return new Blob([head, new Uint8Array(size).fill(128)], { type: 'audio/wav' });
}
