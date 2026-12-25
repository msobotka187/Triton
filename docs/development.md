# Development

Written in TypeScript with [Vite](https://vite.dev), [VexFlow](https://www.vexflow.com) for the sheets in Basic, [Verovio](https://www.verovio.org) for those in Pro and [Tone.js](https://tonejs.github.io) for sound.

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
| `src/tags.ts` | The player's own tags: which songs have them, reading them from storage |
| `src/tag-list.ts`, `src/tag-window.ts` | Ticking the tags of a song; making and changing a tag |
| `src/sheet-file.ts` | Reading .mxl and .musicxml files |
| `src/sheets.ts` | The player's own sheets, stored in the browser |
| `src/transpose.ts` | Writing a sheet in another scale; telling major from minor |
| `src/scale-menu.ts`, `src/title.ts` | The scale button and the song's name, shared by Basic and Pro |
| `src/sheet-page.ts` | Page for one song in Pro: playback of both hands |
| `src/sheet-view.ts`, `src/bar-line.ts` | The sheet that scrolls along, the row of boxes under it |
| `src/edit-page.ts` | The page that edits a sheet: tools, selecting, undo, saving |
| `src/edit-view.ts`, `src/drawn.ts`, `src/placing.ts` | The sheet in the editor: what is where, what is under the mouse |
| `src/notation.ts`, `src/score-edit.ts`, `src/xml.ts` | Reading and changing the notes in a MusicXML file; bars keep their length |
| `src/note-names.ts`, `src/drawings.ts` | Note names and drawings on a sheet, also in Pro |
| `src/colour-wheel.ts`, `src/glyphs.ts`, `src/i18n-editor.ts` | The editor's colour wheel, note symbols and texts |
| `src/follow.ts` | Which notes the player has played, also with mistakes on the way |
| `src/section.ts` | The part of a sheet that is repeated |
| `src/clock.ts` | The time played and left |
| `src/count-in.ts`, `src/played-label.ts` | The clicks before a performance; what stands under a wrong, early or late note. Shared by Basic and Pro |
| `src/perform.ts`, `src/result-view.ts` | A performance in tempo: which key belongs to which note, how well the rhythm was kept; the window with the result |
| `src/score.ts` | What to play from a sheet and when: repeats, ties, tempo changes, clicks |
| `src/musicxml.ts` | Built-in songs as sheets, for Pro |
| `src/engrave.ts`, `src/engraver.ts` | Drawing and timing sheets, in a thread of its own |
| `src/trainer.ts` | Page for one song in Basic: practice, playback, real piano |
| `src/practice.ts` | Judging answers, stats. The figures (right notes, accuracy, streak) are still counted but not shown; `SHOWS_FIGURES` in `src/trainer.ts` brings them back in place of the ways to practise |
| `src/tune.ts` | A song in Basic, in the form that the ratings work with |
| `src/staff.ts` | VexFlow drawing and highlight |
| `src/piano.ts` | Keyboard and key effects |
| `src/audio.ts` | Samples, synth fallback, playback, clicks |
| `src/play-keys.ts` | Play and pause from the keyboard |
| `src/mini-player.ts` | The small window for a song that plays on in the menu; its page stays laid out behind, unseen |
| `src/metronome.ts` | Where the clicks fall in each time signature |
| `src/wood-block.ts` | The sound of the click, computed |
| `src/dial.ts`, `src/dropdown.ts`, `src/icons.ts` | Tempo wheel, roll-out lists, drawings |
| `src/key-bar.ts`, `src/fade.ts` | The piano that scrolls the songs, fading edges of the other lists |
| `src/sheet-zoom.ts` | Making only the notes larger or smaller, and zooming in the editor |
| `src/zoom.ts`, `src/palettes.ts` | Browser zoom and window width, colour palettes |
| `src/i18n.ts` | Texts, note names and key names in six languages |
| `src/settings.ts` | What the browser remembers |
| `src/settings-menu.ts` | The settings window |
| `src/pitch.ts` | Recognising piano notes in sound |
| `src/network.ts` | Small neural network that confirms the note asked for |
| `src/calibration.ts` | Learning one particular piano |
| `src/pianos.ts`, `src/piano-pictures.ts` | The player's saved pianos, and what they look like |
| `src/recorder.ts` | Recordings for finding recognition errors |
| `src/inputs.ts` | Which sound input is the microphone and which the cable |
| `src/midi.ts` | Keys sent by a piano over USB |
| `src/microphone.ts` | Microphone access for the real piano |
| `src/main.ts` | Wires the pages together |

## Adding a melody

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
