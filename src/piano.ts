/** The on-screen keyboard. Songs use D3 to E6, whole sheets as many keys as they need. */

export const PIANO_LOW = 50;
export const PIANO_HIGH = 88;

/** A grand piano's lowest and highest key. */
const [LOWEST, HIGHEST] = [21, 108];
/** C2 to C7, as on keyboards with 61 keys. */
const USUAL = [36, 96];

/** Between two reports of a finger that slides, keys are looked for this far apart, in px. */
const STEP = 4;

/** The keys to show for these notes: whole octaves from C to C, as far as pianos go. */
export function rangeFor(notes: readonly number[]): [low: number, high: number] {
  const low = notes.reduce((a, b) => Math.min(a, b), USUAL[0]);
  const high = notes.reduce((a, b) => Math.max(a, b), USUAL[1]);
  return [Math.max(LOWEST, Math.floor(low / 12) * 12), Math.min(HIGHEST, Math.ceil(high / 12) * 12)];
}

const BLACK = new Set([1, 3, 6, 8, 10]);
const NAMES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
const EFFECTS = ['good', 'bad', 'hint', 'pressed', 'playing', 'right-hand'];

export class Piano {
  private readonly keys = new Map<number, HTMLButtonElement>();
  /** Keys held down on a real piano that says so. They stay lit until let go. */
  private readonly held = new Set<number>();
  /** Key to flicker once the red on the wrong one is over. */
  private pendingHint: number[] = [];
  private wrong: number | null = null;
  private readonly lightTimers: number[] = [];
  /** Fingers and mouse buttons that are down on the keys: where they are and on which key. */
  private readonly sliding = new Map<number, { x: number; y: number; midi: number | null }>();
  /** Playback goes on beside the player, so its keys stay lit whatever is played. */
  accompanied = false;

  constructor(
    private readonly host: HTMLElement,
    onPress: (midi: number) => void,
  ) {
    this.setRange(PIANO_LOW, PIANO_HIGH);

    const midiAt = (place: Element | null) => {
      const key = place && host.contains(place) ? place.closest<HTMLElement>('.key') : null;
      return key ? Number(key.dataset.midi) : null;
    };
    const midiOf = (event: Event) => midiAt(event.target as Element);
    // Sound on press, not release. Click with detail 0 is keyboard activation.
    host.addEventListener('pointerdown', (event) => {
      const midi = midiOf(event);
      if (midi === null || event.button !== 0) return;
      // A finger otherwise belongs to the key it touched first.
      const key = event.target as Element;
      if (key.hasPointerCapture(event.pointerId)) key.releasePointerCapture(event.pointerId);
      this.sliding.set(event.pointerId, { x: event.clientX, y: event.clientY, midi });
      onPress(midi);
    });
    // Sliding strikes every key on the way, however fast it is.
    host.addEventListener('pointermove', (event) => {
      const last = this.sliding.get(event.pointerId);
      if (!last) return;
      if (!event.buttons) {
        this.sliding.delete(event.pointerId);
        return;
      }
      const { x, y } = last;
      const [across, down] = [event.clientX - x, event.clientY - y];
      const steps = Math.max(1, Math.ceil(Math.hypot(across, down) / STEP));
      Object.assign(last, { x: event.clientX, y: event.clientY });
      for (let i = 1; i <= steps; i++) {
        const midi = midiAt(document.elementFromPoint(x + (across * i) / steps, y + (down * i) / steps));
        if (midi === last.midi) continue;
        last.midi = midi;
        if (midi !== null) onPress(midi);
      }
    });
    // Whoever slides off the keys and back on comes back anywhere.
    host.addEventListener('pointerover', (event) => {
      const last = this.sliding.get(event.pointerId);
      if (last && !host.contains(event.relatedTarget as Node | null)) Object.assign(last, { x: event.clientX, y: event.clientY, midi: null });
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      window.addEventListener(type, ({ pointerId }) => this.sliding.delete(pointerId));
    }
    host.addEventListener('click', (event) => {
      const midi = midiOf(event);
      if (midi !== null && event.detail === 0) onPress(midi);
    });
    // A long press on a touchscreen would otherwise open a menu.
    host.addEventListener('contextmenu', (event) => event.preventDefault());
    host.addEventListener('animationend', ({ animationName }) => {
      if (animationName === 'flash-bad') this.showHint();
    });
  }

  /** Show the keys from one to another, both white. */
  setRange(low: number, high: number) {
    if (this.keys.has(low) && this.keys.has(high) && this.keys.size === high - low + 1) return;
    const { host, keys } = this;
    host.replaceChildren();
    keys.clear();
    let whitesBefore = 0;
    for (let midi = low; midi <= high; midi++) {
      const black = BLACK.has(midi % 12);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = black ? 'key black' : 'key white';
      button.dataset.midi = String(midi);
      button.setAttribute('aria-label', `${NAMES[midi % 12]} ${Math.floor(midi / 12) - 1}`);
      if (midi % 12 === 0) button.dataset.name = `C${midi / 12 - 1}`;
      button.style.setProperty('--slot', String(whitesBefore));
      if (!black) whitesBefore++;
      host.append(button);
      keys.set(midi, button);
    }
    host.style.setProperty('--white-keys', String(whitesBefore));
  }

  get hidden() {
    return this.host.hidden !== false;
  }

  /** A hidden piano gives no hints. Flashes are dropped, or they would replay when it returns. */
  set hidden(hidden: boolean) {
    this.host.hidden = hidden;
    this.pendingHint = [];
    for (const key of this.keys.values()) key.classList.remove('good', 'bad', 'hint', 'pressed');
  }

  setEnabled(enabled: boolean) {
    this.host.classList.toggle('is-disabled', !enabled);
  }

  /** Light a key for as long as playback holds its note, or for some seconds. The right hand has its own colour. */
  hold(midi: number, seconds?: number, rightHand = false) {
    this.apply(midi, 'playing');
    this.keys.get(midi)?.classList.toggle('right-hand', rightHand);
    if (seconds) this.lightTimers.push(window.setTimeout(() => this.release(midi), seconds * 1000));
  }

  release(midi: number) {
    this.keys.get(midi)?.classList.remove('playing', 'right-hand');
  }

  /** A key goes down on the real piano. Whatever it then shows lasts until `letGo`. */
  press(midi: number) {
    this.held.add(midi);
    this.keys.get(midi)?.classList.remove(...EFFECTS);
    this.apply(midi, 'held');
  }

  /** The same where nothing is asked for. It leaves what playback shows, which is back once the key is let go. */
  pressFreely(midi: number) {
    this.held.add(midi);
    this.apply(midi, 'held');
  }

  letGo(midi: number) {
    this.held.delete(midi);
    const key = this.keys.get(midi);
    if (key?.classList.contains('good')) key.classList.remove('right-hand');
    key?.classList.remove('held', 'good', 'bad', 'pressed');
    if (midi === this.wrong) this.showHint();
  }

  isHeld(midi: number) {
    return this.held.has(midi);
  }

  /** Light only this key, for some seconds or until something else shows. */
  light(midi: number, seconds: number) {
    this.clear();
    this.hold(midi, seconds);
  }

  /** Shade a key that is played without being judged. Other keys keep their shade. */
  showPressed(midi: number) {
    const key = this.keys.get(midi);
    key?.classList.remove(...EFFECTS);
    void key?.offsetWidth;
    this.apply(midi, 'pressed');
  }

  showCorrect(midi: number, rightHand = false) {
    this.clearLetGo();
    this.apply(midi, 'good');
    this.keys.get(midi)?.classList.toggle('right-hand', rightHand);
  }

  /** Red on the pressed key, then three flickers on the right ones, if any. */
  showWrong(pressed: number, ...expected: number[]) {
    this.clearLetGo();
    this.pendingHint = expected;
    if (!this.keys.has(pressed)) {
      this.showHint(); // a real piano has more keys than this one
      return;
    }
    this.apply(pressed, 'bad');
    this.wrong = pressed;
  }

  private showHint() {
    for (const midi of this.pendingHint) {
      this.keys.get(midi)?.classList.remove(...EFFECTS);
      this.apply(midi, 'hint');
    }
    this.pendingHint = [];
  }

  clear() {
    this.clearKeys([...this.keys.values()]);
  }

  /** Clear all keys but those still held down. */
  private clearLetGo() {
    this.clearKeys([...this.keys].flatMap(([midi, key]) => (this.held.has(midi) || (this.accompanied && key.classList.contains('playing')) ? [] : [key])));
    // An old hint would start again when its key is let go.
    for (const midi of this.held) this.keys.get(midi)?.classList.remove('hint');
  }

  private clearKeys(keys: HTMLButtonElement[]) {
    this.pendingHint = [];
    for (const timer of this.lightTimers.splice(0)) window.clearTimeout(timer);
    for (const key of keys) key.classList.remove(...EFFECTS);
    void this.host.offsetWidth; // lets the same animation restart
  }

  private apply(midi: number, effect: string) {
    this.keys.get(midi)?.classList.add(effect);
  }
}
