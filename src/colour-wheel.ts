/** A colour as hue in degrees, and how strong and how bright it is, from 0 to 1. */
export type Hsv = [hue: number, strength: number, brightness: number];

export function hexOf([hue, strength, brightness]: Hsv): string {
  const part = (n: number) => {
    const k = (n + hue / 60) % 6;
    const value = brightness * (1 - strength * Math.max(0, Math.min(k, 4 - k, 1)));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${part(5)}${part(3)}${part(1)}`;
}

export function hsvOf(hex: string): Hsv {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const most = Math.max(red, green, blue);
  const range = most - Math.min(red, green, blue);
  const turn = !range ? 0 : most === red ? (green - blue) / range : most === green ? 2 + (blue - red) / range : 4 + (red - green) / range;
  return [(turn * 60 + 360) % 360, most ? range / most : 0, most];
}

/** Reads what the player types, such as "7F3EB8". Null if it is no colour. */
export function readHex(text: string): string | null {
  const digits = /^\s*#?([\da-f]{6}|[\da-f]{3})\s*$/i.exec(text)?.[1].toLowerCase();
  if (!digits) return null;
  return `#${digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits}`;
}

declare global {
  /** Only some browsers can pick a colour from the screen. */
  interface Window {
    EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> };
  }
}

const START: Hsv = [272, 0.66, 0.72];
/** For the arrow keys. */
const STEP = { hue: 6, part: 0.04 };

/** The window for a colour of one's own. */
export class ColourWheel {
  private colour: Hsv = START;
  private readonly wheel: HTMLElement;
  private readonly light: HTMLElement;
  private readonly code: HTMLInputElement;
  private onAdd: (colour: string) => void = () => {};

  constructor(private readonly dialog: HTMLDialogElement) {
    const find = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
    this.wheel = find('.wheel');
    this.light = find('.light');
    this.code = find('input');
    this.follow(this.wheel, (x, y) => {
      const [dx, dy] = [x * 2 - 1, 1 - y * 2];
      const hue = (Math.atan2(dy, dx) * 180) / Math.PI;
      this.colour = [(hue + 360) % 360, Math.min(1, Math.hypot(dx, dy)), this.colour[2]];
    });
    this.follow(this.light, (x) => (this.colour = [this.colour[0], this.colour[1], x]));
    this.wheel.addEventListener('keydown', (event) => {
      const [hue, strength, brightness] = this.colour;
      const turn = { ArrowLeft: 1, ArrowRight: -1 }[event.key];
      const out = { ArrowUp: 1, ArrowDown: -1 }[event.key];
      if (turn) this.change(event, [(hue + turn * STEP.hue + 360) % 360, strength, brightness]);
      if (out) this.change(event, [hue, clamp(strength + out * STEP.part), brightness]);
    });
    this.light.addEventListener('keydown', (event) => {
      const [hue, strength, brightness] = this.colour;
      const up = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
      if (up) this.change(event, [hue, strength, clamp(brightness + up * STEP.part)]);
    });
    this.code.addEventListener('input', () => {
      const colour = readHex(this.code.value);
      if (!colour) return;
      this.colour = hsvOf(colour);
      this.show(false);
    });
    this.code.addEventListener('change', () => this.show());
    const pick = find<HTMLButtonElement>('.pick');
    pick.hidden = !window.EyeDropper;
    pick.addEventListener('click', async () => {
      // Closing it without a choice counts as an error.
      const picked = await new window.EyeDropper!().open().catch(() => null);
      const colour = picked && readHex(picked.sRGBHex);
      if (!colour) return;
      this.colour = hsvOf(colour);
      this.show();
    });
    dialog.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      dialog.close();
      this.onAdd(hexOf(this.colour));
    });
    find('.cancel').addEventListener('click', () => dialog.close());
    dialog.addEventListener('pointerdown', ({ target }) => target === dialog && dialog.close());
  }

  /**
   * Opens beside the tools, level with the button, or in the middle where that has no room.
   *
   * @param from colour to start at, instead of the last one
   */
  open(button: Element, tools: Element, onAdd: (colour: string) => void, from?: string) {
    const { dialog } = this;
    this.onAdd = onAdd;
    if (from) this.colour = hsvOf(from);
    const place = (margin: string, left: string, top: string) => Object.assign(dialog.style, { margin, left, top });
    place('', '', '');
    dialog.showModal();
    this.show();
    const { width, height } = dialog.getBoundingClientRect();
    const left = tools.getBoundingClientRect().left - width - 24;
    if (left < 8) return;
    const top = button.getBoundingClientRect().top - 60;
    place('0', `${left}px`, `${Math.max(8, Math.min(top, innerHeight - height - 16))}px`);
  }

  close() {
    this.dialog.close();
  }

  private change(event: Event, colour: Hsv) {
    event.preventDefault();
    this.colour = colour;
    this.show();
  }

  private follow(element: HTMLElement, onMove: (x: number, y: number) => void) {
    const move = ({ clientX, clientY }: PointerEvent) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      onMove(clamp((clientX - left) / width), clamp((clientY - top) / height));
      this.show();
    };
    element.addEventListener('pointerdown', (event) => {
      element.setPointerCapture(event.pointerId);
      move(event);
    });
    element.addEventListener('pointermove', (event) => element.hasPointerCapture(event.pointerId) && move(event));
  }

  private show(withCode = true) {
    const { dialog, colour } = this;
    const [hue, strength, brightness] = colour;
    const angle = (hue * Math.PI) / 180;
    const hex = hexOf(colour);
    const set = (name: string, value: string) => dialog.style.setProperty(name, value);
    set('--picked', hex);
    set('--pure', hexOf([hue, strength, 1]));
    set('--x', `${50 + Math.cos(angle) * strength * 50}%`);
    set('--y', `${50 - Math.sin(angle) * strength * 50}%`);
    set('--bright', `${brightness * 100}%`);
    this.wheel.setAttribute('aria-valuetext', hex);
    this.light.setAttribute('aria-valuenow', String(Math.round(brightness * 100)));
    if (withCode) this.code.value = hex.toUpperCase();
  }
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
