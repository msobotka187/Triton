# Triton

**A piano sight-reading trainer that listens to your real piano.** Read the framed note, play it on your own piano or on the on-screen one, and Triton tells you whether you got it right. Everything runs in your browser; no sound ever leaves it.

![Trainer screen in dark mode, with sheet music above an on-screen piano](docs/trainer.png)

## Features

- **30 melodies**, from *Twinkle, Twinkle* to *Für Elise* and *Vltava*, plus random notes and a run through all notes from A3 to A5
- **Your own piano as the input**, through the microphone, with a calibration that learns how your piano is tuned and how it sounds, saved for each of your pianos
- **15 major and 15 minor keys** (melodies in every key where they fit the staff), with real note values, time signatures and playback
- **Accuracy and streak**, a metronome and a tempo wheel
- **Hide the piano** to practise reading without help
- **Light and dark mode**, and six languages, note names included
- **Works offline** once installed, on a computer or on a tablet in the same Wi-Fi

![Song menu in light mode, showing the opening notes of each song](docs/menu.png)

## Getting started

You need [Node.js](https://nodejs.org) 20.19 or newer (for version 22, 22.12 or newer).

```bash
git clone https://github.com/msobotka187/Triton.git
cd Triton
npm install
npm run dev
```

Open the address it prints, normally http://localhost:5173.

### On a tablet or phone

Connect it to the same Wi-Fi, run `npm run dev:https` instead and open the `https://` address printed next to `Network`. Browsers allow the microphone only over HTTPS. The certificate is self-signed, so the browser warns once; choose to continue.

Anyone on your network can open the site while the server runs. To keep it to this computer, use `npx vite`.

## Using it

- **Songs:** pick a category or search by title, composer or key; accents do not matter. The star keeps a song under *Favourites*. *Exercises* holds random notes and all notes from A3 to A5.
- **Playback:** *Play* starts at the framed note. *Pause* stops there, and you can carry on from that note yourself. *Restart* stops, goes back to the first note and clears the figures. The double triangle opens the next song.
- **Figures:** notes right at the first attempt out of notes played, accuracy, and the current streak. They carry on when you change the scale, and into the next song when you go there with *Next song* or the double triangle. *Restart* and opening a song from the menu start from zero.
- **Rhythm** is shown and played, but never judged: only the pitch counts, and a tied note is played once. While a song plays, its piano keys light up. Random notes keep theirs hidden, as those are the answers.
- **Tempo:** drag the wheel, scroll over it, or use the arrow keys; 30 to 190 quarter notes per minute.
- **Metronome:** clicks while you practise and along with playback, and stresses the first beat of each measure. It is silent in the menu and while calibrating.
- **Dark mode** never changes the sheets or the piano keys.
- **Settings** holds your pianos, the language, light or dark mode and the colours.
- Pianos, theme, colours, language, tempo, metronome, favourites and the scale chosen for each song are kept in the browser, separately for each address.

### Playing on a real piano

Press **Use my piano** and allow the microphone. Each note you strike is judged like a click on the on-screen piano. The bar along the bottom of the button shows how loud the microphone hears you. Sound is analysed in the browser and not stored or sent anywhere, unless you press *Record*.

- **My pianos:** *Settings* keeps a list of your pianos, each with a name, a picture and its own calibration. Tap the one you are about to play.
- **Calibrate:** press *Settings*, then **Calibrate**, in a quiet room and play the 25 keys from A3 to A5 as they light up. Triton then knows how your piano is tuned, how it sounds and how loud it is, so it can follow a piano that is out of tune and is much less easily fooled by talking. It is kept in the browser, separately for each device and address, until you calibrate that piano again. Do that after moving the tablet.
- **Hide the on-screen piano** with *Hide* above its right end, to see more of the notes. The note to play stays blue and flickers red when misplayed. The right key is then not shown, on purpose.
- **Check your piano:** the exercise *All notes, A3 to A5* goes through every white and black key, then lists any that did not match. If one keeps being misheard, click it on the on-screen piano to move on.
- **Held notes** count once, however long they last. Strike the key again for a repeated note.
- **A missed note does not stop the song.** Once the next two notes you play are just how the tune goes on, Triton carries on from there; after two missed notes it needs three. What it did not hear is not counted.
- **Fast playing** works up to about eight notes a second, also when each key is held into the next one. Beyond that, and in repeats of one key faster than six a second, some notes are missed.
- **One note at a time.** Chords are not recognised, and notes blurred by the sustain pedal may be missed.
- **Record** (experimental) saves up to five minutes of what the microphone hears, starting at the first note of the song, for finding out why notes were misheard. Press it again to save. With `npm run dev` or `dev:https` the file goes into the `recordings` folder on the computer, also from a tablet; otherwise the browser downloads it. It is a normal WAV file that also holds, as JSON in a part named `trtn`, the notes asked for and the notes heard with their times. Git ignores the folder.
- **Keep the room fairly quiet.** Loud speech and other instruments can hide notes or be taken for them.
- **Tuning:** without calibration the piano must be within about a quarter of a semitone of A = 440 Hz, with it about half.
- **Speed:** the note asked for is accepted as soon as its pitch is clear, about 0.04 to 0.08 s after the strike plus the device's own microphone delay. Any other note takes up to 0.03 s longer, to be sure it is a mistake.

## Development

Written in TypeScript with [Vite](https://vite.dev), [VexFlow](https://www.vexflow.com) for the sheet music and [Tone.js](https://tonejs.github.io) for sound.

| Command | Does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run dev:https` | The same over HTTPS |
| `npm test` | Unit tests |
| `npm run build` | Type check and production build into `dist/` |

| File | Holds |
| --- | --- |
| `src/theory.ts` | Keys, signatures, staff position → MIDI |
| `src/melodies.ts` | Tunes as scale degrees |
| `src/exercises.ts` | Random sets, melody transposition |
| `src/songs.ts` | What the menu lists: categories, search, chosen scales |
| `src/menu.ts` | Page with all songs |
| `src/trainer.ts` | Page for one song: practice, playback, real piano |
| `src/practice.ts` | Judging answers, stats |
| `src/staff.ts` | VexFlow drawing and highlight |
| `src/piano.ts` | Keyboard and key effects |
| `src/audio.ts` | Samples, synth fallback, playback, clicks |
| `src/metronome.ts` | Where the clicks fall in each time signature |
| `src/dial.ts`, `src/dropdown.ts`, `src/icons.ts` | Tempo wheel, roll-out lists, drawings |
| `src/key-bar.ts`, `src/fade.ts` | The piano that scrolls the songs, fading edges of the other lists |
| `src/zoom.ts`, `src/palettes.ts` | Browser zoom and window width, colour palettes |
| `src/i18n.ts` | Texts, note names and key names in six languages |
| `src/settings.ts` | What the browser remembers |
| `src/settings-menu.ts` | The settings window |
| `src/pitch.ts` | Recognising piano notes in sound |
| `src/network.ts` | Small neural network that confirms the note asked for |
| `src/calibration.ts` | Learning one particular piano |
| `src/pianos.ts`, `src/piano-pictures.ts` | The player's saved pianos, and what they look like |
| `src/recorder.ts` | Recordings for finding recognition errors |
| `src/microphone.ts` | Microphone access for the real piano |
| `src/main.ts` | Wires the pages together |

### Adding a melody

Add an entry to `src/melodies.ts`, one string per staff line with `|` between measures:

| Write | Means |
| --- | --- |
| `5q` | Fifth degree, quarter note |
| `w` `h` `q` `e` `s` | Whole, half, quarter, eighth, sixteenth |
| `5,q` / `1'q` | An octave lower / higher |
| `5q.` | Dotted |
| `5h~ 5e` | Tied |
| `#7q` / `b2q` | A semitone above / below the scale's note |
| `rq` | Quarter rest |

A first measure that is short is a pickup, taken out of the last measure. Tunes wider than a ninth are offered only in the scales where they stay on the staff. The third argument is `'folk'`, `'christmas'` or a composer's surname, which lists the tune under classical. A last argument such as `'C#-minor'` is the key it opens in. Tunes appear in the order of the list. Add its published notes and lengths to `tests/published.ts`; the tests check those, the measure lengths, and the range in every scale offered.

## Credits

- **Font:** [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), SIL Open Font License, served locally.
- **Colours:** combinations 126, 152, 167, 273, 338 and 348 from Sanzo Wada's *A Dictionary of Color Combinations*, values from [this dataset](https://github.com/mattdesl/dictionary-of-colour-combinations), MIT.
- **Piano samples:** Salamander Grand Piano by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), MP3 versions from [Tone.js](https://tonejs.github.io/audio/salamander/).
- **Tunes**, checked for pitch and rhythm in `tests/published.ts`, which notes where a version was adapted:
  - Wikipedia scores: Twinkle Twinkle, Frère Jacques, London Bridge, Row Your Boat, Au clair de la lune (French edition)
  - [flutetunes.com](https://www.flutetunes.com) MIDI files: Mary Had a Little Lamb, Jingle Bells, When the Saints, Yankee Doodle, Old MacDonald, Oh! Susanna, Joy to the World, God Rest Ye Merry, O Come Emmanuel, We Three Kings, and all classical themes, simplified to the melody line
  - Songbook page: Pásli ovce valaši
  - [arduino-songs](https://github.com/robsoncouto/arduino-songs): Ode to Joy, Korobeiniki

## License

The code is under the [MIT License](LICENSE). The piano samples and the font keep their own licenses, listed under [Credits](#credits).
