/** The on-screen keyboard, D3 to E6. */

export const PIANO_LOW = 50;
export const PIANO_HIGH = 88;

const BLACK = new Set([1, 3, 6, 8, 10]);
const NAMES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
const EFFECTS = ['good', 'bad', 'hint', 'pressed', 'playing'];

export class Piano {
  private readonly keys = new Map<number, HTMLButtonElement>();
  /** Key to flicker once the red flash is over. */
  private pendingHint: number | null = null;
  private lightTimer = 0;

  constructor(
    private readonly host: HTMLElement,
    onPress: (midi: number) => void,
  ) {
    const all = Array.from({ length: PIANO_HIGH - PIANO_LOW + 1 }, (_, i) => PIANO_LOW + i);
    const whiteCount = all.filter((m) => !BLACK.has(m % 12)).length;
    host.style.setProperty('--white-keys', String(whiteCount));

    let whitesBefore = 0;
    for (const midi of all) {
      const black = BLACK.has(midi % 12);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = black ? 'key black' : 'key white';
      button.dataset.midi = String(midi);
      button.setAttribute('aria-label', `${NAMES[midi % 12]} ${Math.floor(midi / 12) - 1}`);
      button.style.setProperty('--slot', String(whitesBefore));
      if (!black) whitesBefore++;
      host.append(button);
      this.keys.set(midi, button);
    }

    const midiOf = (event: Event) => {
      const key = (event.target as Element).closest<HTMLElement>('.key');
      return key ? Number(key.dataset.midi) : null;
    };
    // Sound on press, not release. Click with detail 0 is keyboard activation.
    host.addEventListener('pointerdown', (event) => {
      const midi = midiOf(event);
      if (midi !== null && event.button === 0) onPress(midi);
    });
    host.addEventListener('click', (event) => {
      const midi = midiOf(event);
      if (midi !== null && event.detail === 0) onPress(midi);
    });
    // A long press on a touchscreen would otherwise open a menu.
    host.addEventListener('contextmenu', (event) => event.preventDefault());
    host.addEventListener('animationend', ({ animationName }) => {
      if (animationName !== 'flash-bad' || this.pendingHint === null) return;
      this.apply(this.pendingHint, 'hint');
      this.pendingHint = null;
    });
  }

  get hidden() {
    return this.host.hidden !== false;
  }

  /** A hidden piano gives no hints. Flashes are dropped, or they would replay when it returns. */
  set hidden(hidden: boolean) {
    this.host.hidden = hidden;
    this.pendingHint = null;
    for (const key of this.keys.values()) key.classList.remove('good', 'bad', 'hint', 'pressed');
  }

  setEnabled(enabled: boolean) {
    this.host.classList.toggle('is-disabled', !enabled);
  }

  /** Light a key for as long as playback holds its note. */
  hold(midi: number) {
    this.apply(midi, 'playing');
  }

  release(midi: number) {
    this.keys.get(midi)?.classList.remove('playing');
  }

  /** Light only this key, for some seconds or until something else shows. */
  light(midi: number, seconds: number) {
    this.clear();
    this.hold(midi);
    this.lightTimer = window.setTimeout(() => this.release(midi), seconds * 1000);
  }

  /** Shade a key that is played without being judged. Other keys keep their shade. */
  showPressed(midi: number) {
    const key = this.keys.get(midi);
    key?.classList.remove(...EFFECTS);
    void key?.offsetWidth;
    this.apply(midi, 'pressed');
  }

  showCorrect(midi: number) {
    this.clear();
    this.apply(midi, 'good');
  }

  /** Red on the pressed key, then three flickers on the right one. */
  showWrong(pressed: number, expected: number) {
    this.clear();
    if (!this.keys.has(pressed)) {
      this.apply(expected, 'hint'); // a real piano has more keys than this one
      return;
    }
    this.apply(pressed, 'bad');
    this.pendingHint = expected;
  }

  clear() {
    this.pendingHint = null;
    window.clearTimeout(this.lightTimer);
    for (const key of this.keys.values()) key.classList.remove(...EFFECTS);
    void this.host.offsetWidth; // lets the same animation restart
  }

  private apply(midi: number, effect: string) {
    this.keys.get(midi)?.classList.add(effect);
  }
}
