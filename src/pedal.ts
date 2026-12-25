import type { Audio } from './audio';

/** The sustain pedal of the pianos on the screen: one for all of them, with a button beside each. */
export class Pedal {
  private down = false;

  constructor(
    private readonly buttons: Iterable<HTMLButtonElement>,
    private readonly audio: Pick<Audio, 'setPedal'>,
  ) {
    for (const button of buttons) button.addEventListener('click', () => this.set(!this.down));
  }

  /** For when its button goes away, or nothing would show that it is down. */
  lift() {
    if (this.down) this.set(false);
  }

  private set(down: boolean) {
    this.down = down;
    for (const button of this.buttons) button.ariaPressed = String(down);
    this.audio.setPedal(down);
  }
}
