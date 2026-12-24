/**
 * Tunes taken from published sources (see docs/credits.md), as note:length in quarter
 * notes. Most are decoded from MIDI, ABC or LilyPond files, where a length runs
 * to the next note and so includes any rest. The last length is not compared.
 *
 * - mary, jingle-bells: the source writes half these lengths; doubled here.
 * - saints: the source sings "Oh" again before the last line, and has one note
 *   for "in that"; ours follows the two-note version taught elsewhere.
 * - korobeiniki: the second half starts on the beat, as in the folk song.
 * - oh-susanna: the source plays the tune with small variations; this is its
 *   first verse, the chorus, and the verse ending again.
 * - pasli-ovce: read from the user's songbook page.
 * - Classical themes leave out trills, grace notes and turns. Beyond that:
 *   nocturne: bar 3 is C♯ held for three beats and a plain B, where Chopin has
 *   a run of quick notes; the last D♯ fills its bar. minuet: bar 8 is one long A.
 *   new-world: ends with the quiet close instead of the climb. fur-elise and
 *   canon: stop on the tonic.
 */
export const PUBLISHED: Record<string, [key: string, notes: string]> = {
  'ode-to-joy': ['C-major', `
    E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:0.5 D4:2 E4:1 E4:1
    F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:0.5 C4:2`],
  'twinkle': ['C-major', `
    C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2 G4:1 G4:1 F4:1 F4:1
    E4:1 E4:1 D4:2 G4:1 G4:1 F4:1 F4:1 E4:1 E4:1 D4:2 C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1
    F4:1 E4:1 E4:1 D4:1 D4:1 C4:2`],
  'frere-jacques': ['F-major', `
    F4:1 G4:1 A4:1 F4:1 F4:1 G4:1 A4:1 F4:1 A4:1 Bb4:1 C5:2 A4:1 Bb4:1 C5:2 C5:0.5 D5:0.5 C5:0.5
    Bb4:0.5 A4:1 F4:1 C5:0.5 D5:0.5 C5:0.5 Bb4:0.5 A4:1 F4:1 F4:1 C4:1 F4:2 F4:1 C4:1 F4:2`],
  'mary': ['C-major', `
    E5:1.5 D5:0.5 C5:1 D5:1 E5:1 E5:1 E5:2 D5:1 D5:1 D5:2 E5:1 G5:1 G5:2 E5:1.5 D5:0.5 C5:1 D5:1
    E5:1 E5:1 E5:1 E5:1 D5:1 D5:1 E5:1 D5:1 C5:4`],
  'jingle-bells': ['C-major', `
    E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:0.5 E5:4 F5:1 F5:1 F5:1.5 F5:0.5 F5:1 E5:1
    E5:1 E5:0.5 E5:0.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2 E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1
    C5:1.5 D5:0.5 E5:4 F5:1 F5:1 F5:1.5 F5:0.5 F5:1 E5:1 E5:1 E5:0.5 E5:0.5 G5:1 G5:1 F5:1 D5:1
    C5:1`],
  'saints': ['G-major', `
    G4:1 B4:1 C5:1 D5:5 G4:1 B4:1 C5:1 D5:5 G4:1 B4:1 C5:1 D5:2 B4:2 G4:2 B4:2 A4:5 B4:1 B4:1
    A4:1 G4:3 G4:1 B4:2 D5:1 D5:1 D5:1 C5:5 B4:1 C5:1 D5:2 B4:2 G4:2 A4:2 G4:1`],
  'london-bridge': ['F-major', `
    C5:0.75 D5:0.25 C5:0.5 Bb4:0.5 A4:0.5 Bb4:0.5 C5:1 G4:0.5 A4:0.5 Bb4:1 A4:0.5 Bb4:0.5 C5:1
    C5:0.75 D5:0.25 C5:0.5 Bb4:0.5 A4:0.5 Bb4:0.5 C5:1 G4:1 C5:1 A4:0.5 F4:1.5`],
  'au-clair': ['C-major', `
    C5:1 C5:1 C5:1 D5:1 E5:2 D5:2 C5:1 E5:1 D5:1 D5:1 C5:4 C5:1 C5:1 C5:1 D5:1 E5:2 D5:2 C5:1
    E5:1 D5:1 D5:1 C5:4 D5:1 D5:1 D5:1 D5:1 A4:2 A4:2 D5:1 C5:1 B4:1 A4:1 G4:4 C5:1 C5:1 C5:1
    D5:1 E5:2 D5:2 C5:1 E5:1 D5:1 D5:1 C5:4`],
  'yankee-doodle': ['Eb-major', `
    D#5:0.5 D#5:0.5 F5:0.5 G5:0.5 D#5:0.5 G5:0.5 F5:0.5 A#4:0.5 D#5:0.5 D#5:0.5 F5:0.5 G5:0.5
    D#5:1 D5:0.5 A#4:0.5 D#5:0.5 D#5:0.5 F5:0.5 G5:0.5 G#5:0.5 G5:0.5 F5:0.5 D#5:0.5 D5:0.5
    A#4:0.5 C5:0.5 D5:0.5 D#5:1 D#5:1`],
  'old-macdonald': ['G-major', `
    G4:1 G4:1 G4:1 D4:1 E4:1 E4:1 D4:2 B4:1 B4:1 A4:1 A4:1 G4:3 D4:1 G4:1 G4:1 G4:1 D4:1 E4:1
    E4:1 D4:2 B4:1 B4:1 A4:1 A4:1 G4:3`],
  'row-your-boat': ['C-major', `
    C4:1.5 C4:1.5 C4:1 D4:0.5 E4:1.5 E4:1 D4:0.5 E4:1 F4:0.5 G4:3 C5:0.5 C5:0.5 C5:0.5 G4:0.5
    G4:0.5 G4:0.5 E4:0.5 E4:0.5 E4:0.5 C4:0.5 C4:0.5 C4:0.5 G4:1 F4:0.5 E4:1 D4:0.5 C4:3`],
  'oh-susanna': ['G-major', `
    G4:0.25 A4:0.25 B4:0.5 D5:0.5 D5:0.5 E5:0.5 D5:0.5 B4:0.5 G4:0.75 A4:0.25 B4:0.5 B4:0.5
    A4:0.5 G4:0.5 A4:1.5 G4:0.25 A4:0.25 B4:0.5 D5:0.5 D5:0.75 E5:0.25 D5:0.5 B4:0.5 G4:0.75
    A4:0.25 B4:0.5 B4:0.5 A4:0.5 A4:0.5 G4:2 C5:1 C5:1 E5:0.5 E5:1 E5:0.5 D5:0.5 D5:0.5 B4:0.5
    G4:0.5 A4:1.5 G4:0.25 A4:0.25 B4:0.5 D5:0.5 D5:0.75 E5:0.25 D5:0.5 B4:0.5 G4:0.75 A4:0.25
    B4:0.5 B4:0.5 A4:0.5 A4:0.5 G4:2`],
  'joy-to-the-world': ['D-major', `
    D6:1 C#6:0.75 B5:0.25 A5:1.5 G5:0.5 F#5:1 E5:1 D5:1.5 A5:0.5 B5:1.5 B5:0.5 C#6:1.5 C#6:0.5
    D6:1.5 D6:0.5 D6:0.5 C#6:0.5 B5:0.5 A5:0.5 A5:0.75 G5:0.25 F#5:0.5 D6:0.5 D6:0.5 C#6:0.5
    B5:0.5 A5:0.5 A5:0.75 G5:0.25 F#5:0.5 F#5:0.5 F#5:0.5 F#5:0.5 F#5:0.5 F#5:0.25 G5:0.25
    A5:1.5 G5:0.25 F#5:0.25 E5:0.5 E5:0.5 E5:0.5 E5:0.25 F#5:0.25 G5:1.5 F#5:0.25 E5:0.25 D5:0.5
    D6:1 B5:0.5 A5:0.75 G5:0.25 F#5:0.5 G5:0.5 F#5:1 E5:1 D5:1`],
  'god-rest-ye': ['E-minor', `
    E4:1 E4:1 B4:1 B4:1 A4:1 G4:1 F#4:1 E4:1 D4:1 E4:1 F#4:1 G4:1 A4:1 B4:3 E4:1 E4:1 B4:1 B4:1
    A4:1 G4:1 F#4:1 E4:1 D4:1 E4:1 F#4:1 G4:1 A4:1 B4:3 B4:1 C5:1 A4:1 B4:1 C5:1 D5:1 E5:1 B4:1
    A4:1 G4:1 E4:1 F#4:1 G4:1 A4:2 G4:1 A4:1 B4:2 C5:1 B4:1 B4:1 A4:1 G4:1 F#4:1 E4:2 G4:0.5
    F#4:0.5 E4:1 A4:2 G4:1 A4:1 B4:1 C5:1 D5:1 E5:1 B4:1 A4:1 G4:1 F#4:1 E4:3`],
  'o-come-emmanuel': ['E-minor', `
    E5:1 G5:1 B5:1 B5:1 B5:1 A5:1 C6:1 B5:1 A5:1 G5:3 A5:1 B5:1 G5:1 E5:1 G5:1 A5:1 F#5:1 E5:1
    D5:1 E5:3 A5:1 A5:1 E5:1 E5:1 F#5:1 G5:2 F#5:1 E5:1 D5:3 G5:1 A5:1 B5:1 B5:1 B5:1 A5:1 C6:1
    B5:1 A5:1 G5:3 D6:1 D6:3 B5:1 B5:3 B5:1 A5:1 C6:1 B5:1 A5:1 G5:3 A5:1 B5:1 G5:1 E5:1 G5:1
    A5:1 F#5:1 E5:1 D5:1 E5:1`],
  'we-three-kings': ['E-minor', `
    B5:1 A5:0.5 G5:1 E5:0.5 F#5:0.5 G5:0.5 F#5:0.5 E5:1.5 B5:1 A5:0.5 G5:1 E5:0.5 F#5:0.5 G5:0.5
    F#5:0.5 E5:1.5 G5:1 G5:0.5 A5:1 A5:0.5 B5:1 B5:0.5 D6:0.5 C6:0.5 B5:0.5 A5:0.5 B5:0.5 A5:0.5
    G5:1 F#5:0.5 E5:1.5`],
  'korobeiniki': ['A-minor', `
    E5:1 B4:0.5 C5:0.5 D5:1 C5:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 E5:1 D5:0.5 C5:0.5 B4:1.5 C5:0.5
    D5:1 E5:1 C5:1 A4:1 A4:2 D5:1.5 F5:0.5 A5:1 G5:0.5 F5:0.5 E5:1.5 C5:0.5 E5:1 D5:0.5 C5:0.5
    B4:1 B4:0.5 C5:0.5 D5:1 E5:1 C5:1 A4:1 A4:2`],
  'swan-lake': ['B-minor', `
    F#5:2 B4:0.5 C#5:0.5 D5:0.5 E5:0.5 F#5:1.5 D5:0.5 F#5:1.5 D5:0.5 F#5:1.5 B4:0.5 D5:0.5
    B4:0.5 G4:0.5 D5:0.5 B4:2.5 E5:0.5 D5:0.5 C#5:0.5 F#5:2 B4:0.5 C#5:0.5 D5:0.5 E5:0.5 F#5:1.5
    D5:0.5 F#5:1.5 D5:0.5 F#5:1.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 D5:0.5 B4:3`],
  'pasli-ovce': ['C-major', `
    C5:0.5 G4:0.5 G4:0.5 F4:0.5 E4:0.5 F4:0.5 G4:1 C5:0.5 G4:0.5 G4:0.5 F4:0.5 E4:0.5 D4:0.5 C4:1
    C4:0.5 E4:0.5 E4:0.5 F4:0.5 E4:0.5 D4:0.5 E4:1 C4:0.5 E4:0.5 E4:0.5 F4:0.5 E4:0.5 D4:0.5 C4:1`],
  nocturne: ['C#-minor', `
    G#5:2 F#5:2 G#5:2 C#5:2 C#6:3 B5:1 A5:4 G#5:2 D#5:2 E5:2 F#5:1 C#5:1 D#5:3.5 C#5:0.5 D#5:4`],
  'fur-elise': ['A-minor', `
    E5:0.25 D#5:0.25 E5:0.25 D#5:0.25 E5:0.25 B4:0.25 D5:0.25 C5:0.25 A4:0.75 C4:0.25 E4:0.25
    A4:0.25 B4:0.75 E4:0.25 G#4:0.25 B4:0.25 C5:0.75 E4:0.25 E5:0.25 D#5:0.25 E5:0.25 D#5:0.25
    E5:0.25 B4:0.25 D5:0.25 C5:0.25 A4:0.75 C4:0.25 E4:0.25 A4:0.25 B4:0.75 E4:0.25 C5:0.25
    B4:0.25 A4:1`],
  'mountain-king': ['B-minor', `
    B3:0.5 C#4:0.5 D4:0.5 E4:0.5 F#4:0.5 D4:0.5 F#4:1 F4:0.5 C#4:0.5 F4:1 E4:0.5 C4:0.5 E4:1
    B3:0.5 C#4:0.5 D4:0.5 E4:0.5 F#4:0.5 D4:0.5 F#4:0.5 B4:0.5 A4:0.5 F#4:0.5 D4:0.5 F#4:0.5 A4:2`],
  vltava: ['E-minor', `
    B4:0.5 E5:1 F#5:0.5 G5:1 A5:0.5 B5:1 B5:0.5 B5:1.5 C6:1.5 C6:1.5 B5:2.5 B5:0.5 A5:1.5 A5:1
    A5:0.5 G5:1 A5:0.5 G5:1 G5:0.5 F#5:1.5 F#5:1 F#5:0.5 E5:2.5`],
  canon: ['D-major', `
    F#5:1 E5:1 D5:1 C#5:1 B4:1 A4:1 B4:1 C#5:1 D5:1 C#5:1 B4:1 A4:1 G4:1 F#4:1 G4:1 E4:1 D4:4`],
  minuet: ['G-major', `
    D5:1 G4:0.5 A4:0.5 B4:0.5 C5:0.5 D5:1 G4:1 G4:1 E5:1 C5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5:1 G4:1
    G4:1 C5:1 D5:0.5 C5:0.5 B4:0.5 A4:0.5 B4:1 C5:0.5 B4:0.5 A4:0.5 G4:0.5 F#4:1 G4:0.5 A4:0.5
    B4:0.5 G4:0.5 A4:3 D5:1 G4:0.5 A4:0.5 B4:0.5 C5:0.5 D5:1 G4:1 G4:1 E5:1 C5:0.5 D5:0.5 E5:0.5
    F#5:0.5 G5:1 G4:1 G4:1 C5:1 D5:0.5 C5:0.5 B4:0.5 A4:0.5 B4:1 C5:0.5 B4:0.5 A4:0.5 G4:0.5 A4:1
    B4:0.5 A4:0.5 G4:0.5 F#4:0.5 G4:3`],
  spring: ['E-major', `
    E5:0.5 G#5:0.5 G#5:0.5 G#5:0.5 F#5:0.25 E5:0.25 B5:1.5 B5:0.25 A5:0.25 G#5:0.5 G#5:0.5 G#5:0.5
    F#5:0.25 E5:0.25 B5:1.5 B5:0.25 A5:0.25 G#5:0.5 A5:0.25 B5:0.25 A5:0.5 G#5:0.5 F#5:0.5 D#5:0.5
    B4:0.5 E5:0.5 G#5:0.5 G#5:0.5 G#5:0.5 F#5:0.25 E5:0.25 B5:1.5 B5:0.25 A5:0.25 G#5:0.5 G#5:0.5
    G#5:0.5 F#5:0.25 E5:0.25 B5:1.5 B5:0.25 A5:0.25 G#5:0.5 A5:0.25 B5:0.25 A5:0.5 G#5:0.5 F#5:1.5
    E5:0.5 B5:0.5 A5:0.25 G#5:0.25 A5:0.5 B5:0.5 C#6:0.5 B5:1 E5:0.5 B5:0.5 A5:0.25 G#5:0.25 A5:0.5
    B5:0.5 C#6:0.5 B5:1 E5:0.5 C#6:0.5 B5:1 A5:0.5 G#5:0.5 F#5:0.25 E5:0.25 F#5:1 E5:1.5`],
  nachtmusik: ['G-major', `
    G5:1.5 D5:0.5 G5:1.5 D5:0.5 G5:0.5 D5:0.5 G5:0.5 B5:0.5 D6:2 C6:1.5 A5:0.5 C6:1.5 A5:0.5 C6:0.5
    A5:0.5 F#5:0.5 A5:0.5 D5:2`],
  lullaby: ['Eb-major', `
    G4:0.5 G4:0.5 Bb4:1.5 G4:0.5 G4:1 Bb4:2 G4:0.5 Bb4:0.5 Eb5:1 D5:1.5 C5:0.5 C5:1 Bb4:1 F4:0.5
    G4:0.5 Ab4:1 F4:1 F4:0.5 G4:0.5 Ab4:2 F4:0.5 Ab4:0.5 D5:0.5 C5:0.5 Bb4:1 D5:1 Eb5:2 Eb4:0.5
    Eb4:0.5 Eb5:2 C5:0.5 Ab4:0.5 Bb4:2 G4:0.5 Eb4:0.5 Ab4:1 Bb4:1 C5:1 Bb4:2 Eb4:0.5 Eb4:0.5 Eb5:2
    C5:0.5 Ab4:0.5 Bb4:2 G4:0.5 Eb4:0.5 Ab4:1 G4:1 F4:1 Eb4:2`],
  'morning-mood': ['E-major', `
    B5:0.5 G#5:0.5 F#5:0.5 E5:0.5 F#5:0.5 G#5:0.5 B5:0.5 G#5:0.5 F#5:0.5 E5:0.5 F#5:0.25 G#5:0.25
    F#5:0.25 G#5:0.25 B5:0.5 G#5:0.5 B5:0.5 C#6:0.5 G#5:0.5 C#6:0.5 B5:0.5 G#5:0.5 F#5:0.5 E5:1.5`],
  'new-world': ['Db-major', `
    F4:0.75 Ab4:0.25 Ab4:1 F4:0.75 Eb4:0.25 Db4:1 Eb4:0.75 F4:0.25 Ab4:0.75 F4:0.25 Eb4:2 F4:0.75
    Ab4:0.25 Ab4:1 F4:0.75 Eb4:0.25 Db4:1 Eb4:0.5 F4:0.5 Eb4:0.75 Db4:0.25 Db4:2 Bb4:0.75 Db5:0.25
    Db5:1 C5:0.5 Ab4:0.5 Bb4:1 Bb4:0.5 Db5:0.5 C5:0.5 Ab4:0.5 Bb4:2 Bb4:0.75 Db5:0.25 Db5:1 C5:0.5
    Ab4:0.5 Bb4:1 Bb4:0.5 Db5:0.5 C5:0.5 Ab4:0.5 Bb4:2 F4:0.75 Ab4:0.25 Ab4:1 F4:0.75 Eb4:0.25 Db4:1
    Eb4:0.75 F4:0.25 Ab4:0.75 F4:0.25 Eb4:2 F4:0.75 Ab4:0.25 Ab4:1 F4:0.75 Eb4:0.25 Db4:1 Eb4:0.5
    F4:0.5 Eb4:0.75 Db4:0.25 Db4:2`],
};
