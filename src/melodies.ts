import type { Mode } from './theory';

/** Whole, half, quarter, eighth, sixteenth. */
export type Duration = 'w' | 'h' | 'q' | 'e' | 's';

/** One written sign: a notehead or a rest. */
export interface Sign {
  /** Steps from the tonic (0 = tonic, 7 = octave above), or null for a rest. */
  step: number | null;
  /** Semitones away from the key: +1 raised, −1 lowered, 0 as the signature says. */
  alter: number;
  duration: Duration;
  dotted: boolean;
  /** Joined to the next sign, which sounds as part of this note. */
  tied: boolean;
}

export type Measure = readonly Sign[];
export type Meter = readonly [beats: number, unit: number];

export type Category = 'classical' | 'folk' | 'christmas' | 'exercises';

export interface Melody {
  id: string;
  title: string;
  category: Category;
  /** Surname, for classical themes. */
  composer?: string;
  mode: Mode;
  meter: Meter;
  /** Original key of a classical theme. Other tunes open in C major or A minor. */
  home?: string;
  /** Staff lines, each a list of measures. */
  lines: readonly (readonly Measure[])[];
}

const QUARTERS: Record<Duration, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };

/** Length in quarter notes. */
export const signLength = ({ duration, dotted }: Pick<Sign, 'duration' | 'dotted'>) =>
  QUARTERS[duration] * (dotted ? 1.5 : 1);

/**
 * Parse one staff line. Signs are a scale degree 1–7 plus a length, with "|"
 * between measures:
 *
 *   5q    quarter note on the fifth degree     5,q   an octave lower
 *   5q.   dotted                               1'q   an octave higher
 *   5h~   tied to the next sign                rq    quarter rest
 *   #7q   raised a semitone from the key       b2q   lowered a semitone
 *
 * A tune spanning more than a ninth does not fit A3–A5 in every key; it is then
 * offered only in the keys where it does.
 */
export function parseLine(line: string): Measure[] {
  return line.split('|').map((measure) =>
    measure
      .trim()
      .split(/\s+/)
      .map((token) => {
        const match = /^(?:([#b]?)([1-7])([,']?)|r)([whqes])(\.?)(~?)$/.exec(token);
        if (!match) throw new Error(`Bad note "${token}" in "${line}"`);
        const [, accidental, degree, octave, duration, dot, tie] = match;
        const shift = octave === ',' ? -7 : octave === "'" ? 7 : 0;
        return {
          step: degree ? Number(degree) - 1 + shift : null,
          alter: accidental === '#' ? 1 : accidental === 'b' ? -1 : 0,
          duration: duration as Duration,
          dotted: dot === '.',
          tied: tie === '~',
        };
      }),
  );
}

/** `by` is a composer's surname, or the category of a tune that has none. */
const melody = (
  id: string,
  title: string,
  by: string,
  mode: Mode,
  meter: Meter,
  lines: string[],
  home?: string,
): Melody => ({
  id,
  title,
  ...(by === 'folk' || by === 'christmas' || by === 'exercises'
    ? { category: by }
    : { category: 'classical', composer: by }),
  mode,
  meter,
  home,
  lines: lines.map(parseLine),
});

/**
 * In the order the menu shows them. Classical themes are the melody line only,
 * with trills and ornaments left out.
 */
export const MELODIES: readonly Melody[] = [
  melody('pasli-ovce', 'Pásli ovce valaši', 'folk', 'major', [2, 4], [
    "1'e 5e 5e 4e | 3e 4e 5q | 1'e 5e 5e 4e",
    '3e 2e 1q | 1e 3e 3e 4e | 3e 2e 3q',
    '1e 3e 3e 4e | 3e 2e 1q',
  ]),
  melody('twinkle', 'Twinkle, Twinkle, Little Star', 'folk', 'major', [4, 4], [
    '1q 1q 5q 5q | 6q 6q 5h | 4q 4q 3q 3q | 2q 2q 1h',
    '5q 5q 4q 4q | 3q 3q 2h | 5q 5q 4q 4q | 3q 3q 2h',
    '1q 1q 5q 5q | 6q 6q 5h | 4q 4q 3q 3q | 2q 2q 1h',
  ]),
  melody('ode-to-joy', 'Ode to Joy', 'Beethoven', 'major', [4, 4], [
    '3q 3q 4q 5q | 5q 4q 3q 2q | 1q 1q 2q 3q | 3q. 2e 2h',
    '3q 3q 4q 5q | 5q 4q 3q 2q | 1q 1q 2q 3q | 2q. 1e 1h',
  ]),
  melody('nocturne', 'Nocturne in C♯ minor', 'Chopin', 'minor', [4, 4], [
    "5h 4h | 5h 1h | 1'h. 7q | 6w",
    '5h 2h | 3h 4q 1q | 2h.~ 2e 1e | 2w',
  ], 'C#-minor'),
  melody('fur-elise', 'Für Elise', 'Beethoven', 'minor', [3, 8], [
    '5s #4s | 5s #4s 5s 2s 4s 3s | 1e rs 3,s 5,s 1s | 2e rs 5,s #7,s 2s | 3e rs 5,s 5s #4s',
    '5s #4s 5s 2s 4s 3s | 1e rs 3,s 5,s 1s | 2e rs 5,s 3s 2s | 1q',
  ], 'A-minor'),
  melody('vltava', 'Vltava', 'Smetana', 'minor', [6, 8], [
    '5,e | 1q 2e 3q 4e | 5q 5e 5q. | 6q. 6q. | 5q.~ 5q 5e',
    '4q. 4q 4e | 3q 4e 3q 3e | 2q. 2q 2e | 1q.~ 1q',
  ], 'E-minor'),
  melody('canon', 'Canon in D', 'Pachelbel', 'major', [4, 4], [
    '3q 2q 1q 7,q | 6,q 5,q 6,q 7,q | 1q 7,q 6,q 5,q | 4,q 3,q 4,q 2,q | 1,w',
  ], 'D-major'),
  melody('mountain-king', 'In the Hall of the Mountain King', 'Grieg', 'minor', [4, 4], [
    '1e 2e 3e 4e 5e 3e 5q | #4e 2e #4q 4e b2e 4q',
    "1e 2e 3e 4e 5e 3e 5e 1'e | 7e 5e 3e 5e 7h",
  ], 'B-minor'),
  melody('spring', 'Spring', 'Vivaldi', 'major', [4, 4], [
    '1e | 3e 3e 3e 2s 1s 5q. 5s 4s | 3e 3e 3e 2s 1s 5q. 5s 4s',
    '3e 4s 5s 4e 3e 2e 7,e 5,e 1e | 3e 3e 3e 2s 1s 5q. 5s 4s',
    '3e 3e 3e 2s 1s 5q. 5s 4s | 3e 4s 5s 4e 3e 2q. 1e',
    '5e 4s 3s 4e 5e 6e 5q 1e | 5e 4s 3s 4e 5e 6e 5q 1e',
    '6e 5q 4e 3e 2s 1s 2q | 1h rq re',
  ], 'E-major'),
  melody('swan-lake', 'Swan Lake', 'Tchaikovsky', 'minor', [4, 4], [
    '5h 1e 2e 3e 4e | 5q. 3e 5q. 3e | 5q. 1e 3e 1e 6,e 3e | 1h~ 1e 4e 3e 2e',
    '5h 1e 2e 3e 4e | 5q. 3e 5q. 3e | 5q. 1e 3e 1e 6,e 3e | 1h. rq',
  ], 'B-minor'),
  melody('minuet', 'Minuet in G', 'Petzold', 'major', [3, 4], [
    "5q 1e 2e 3e 4e | 5q 1q 1q | 6q 4e 5e 6e 7e | 1'q 1q 1q",
    '4q 5e 4e 3e 2e | 3q 4e 3e 2e 1e | 7,q 1e 2e 3e 1e | 2h.',
    "5q 1e 2e 3e 4e | 5q 1q 1q | 6q 4e 5e 6e 7e | 1'q 1q 1q",
    '4q 5e 4e 3e 2e | 3q 4e 3e 2e 1e | 2q 3e 2e 1e 7,e | 1h.',
  ], 'G-major'),
  melody('jingle-bells', 'Jingle Bells', 'christmas', 'major', [4, 4], [
    '3q 3q 3h | 3q 3q 3h | 3q 5q 1q. 2e | 3w',
    '4q 4q 4q. 4e | 4q 3q 3q 3e 3e | 3q 2q 2q 3q | 2h 5h',
    '3q 3q 3h | 3q 3q 3h | 3q 5q 1q. 2e | 3w',
    '4q 4q 4q. 4e | 4q 3q 3q 3e 3e | 5q 5q 4q 2q | 1w',
  ]),
  melody('nachtmusik', 'Eine kleine Nachtmusik', 'Mozart', 'major', [4, 4], [
    '1q re 5,e 1q re 5,e | 1e 5,e 1e 3e 5q rq',
    '4q re 2e 4q re 2e | 4e 2e 7,e 2e 5,q rq',
  ], 'G-major'),
  melody('frere-jacques', 'Frère Jacques', 'folk', 'major', [4, 4], [
    '1q 2q 3q 1q | 1q 2q 3q 1q | 3q 4q 5h | 3q 4q 5h',
    '5e 6e 5e 4e 3q 1q | 5e 6e 5e 4e 3q 1q | 1q 5,q 1h | 1q 5,q 1h',
  ]),
  melody('lullaby', 'Lullaby', 'Brahms', 'major', [3, 4], [
    "3e 3e | 5q. 3e 3q | 5h 3e 5e | 1'q 7q. 6e | 6q 5q 2e 3e",
    "4q 2q 2e 3e | 4h 2e 4e | 7e 6e 5q 7q | 1'h 1e 1e",
    "1'h 6e 4e | 5h 3e 1e | 4q 5q 6q | 5h 1e 1e",
    "1'h 6e 4e | 5h 3e 1e | 4q 3q 2q | 1h",
  ], 'Eb-major'),
  melody('korobeiniki', 'Korobeiniki', 'folk', 'minor', [4, 4], [
    '5q 2e 3e 4q 3e 2e | 1q 1e 3e 5q 4e 3e | 2q. 3e 4q 5q | 3q 1q 1h',
    "4q. 6e 1'q 7e 6e | 5q. 3e 5q 4e 3e | 2q 2e 3e 4q 5q | 3q 1q 1h",
  ]),
  melody('morning-mood', 'Morning Mood', 'Grieg', 'major', [6, 8], [
    '5e 3e 2e 1e 2e 3e | 5e 3e 2e 1e 2s 3s 2s 3s',
    '5e 3e 5e 6e 3e 6e | 5e 3e 2e 1q.',
  ], 'E-major'),
  melody('mary', 'Mary Had a Little Lamb', 'folk', 'major', [4, 4], [
    '3q. 2e 1q 2q | 3q 3q 3h | 2q 2q 2h | 3q 5q 5h',
    '3q. 2e 1q 2q | 3q 3q 3q 3q | 2q 2q 3q 2q | 1w',
  ]),
  melody('new-world', 'New World Symphony, Largo', 'Dvořák', 'major', [4, 4], [
    '3e. 5s 5q 3e. 2s 1q | 2e. 3s 5e. 3s 2h',
    '3e. 5s 5q 3e. 2s 1q | 2e 3e 2e. 1s 1h',
    "6e. 1's 1'q 7e 5e 6q | 6e 1'e 7e 5e 6h",
    "6e. 1's 1'q 7e 5e 6q | 6e 1'e 7e 5e 6h",
    '3e. 5s 5q 3e. 2s 1q | 2e. 3s 5e. 3s 2h',
    '3e. 5s 5q 3e. 2s 1q | 2e 3e 2e. 1s 1h',
  ], 'Db-major'),
  melody('saints', 'When the Saints Go Marching In', 'folk', 'major', [4, 4], [
    'rq 1q 3q 4q | 5w~ | 5q 1q 3q 4q | 5w~',
    '5q 1q 3q 4q | 5h 3h | 1h 3h | 2w~',
    '2q 3q 3q 2q | 1h. 1q | 3h 5q 5q | 5q 4h.~',
    '4q rq 3q 4q | 5h 3h | 1h 2h | 1w',
  ]),
  melody('joy-to-the-world', 'Joy to the World', 'christmas', 'major', [2, 4], [
    "1'q 7e. 6s | 5q. 4e | 3q 2q | 1q. 5e",
    "6q. 6e | 7q. 7e | 1'q. 1'e | 1'e 7e 6e 5e",
    "5e. 4s 3e 1'e | 1'e 7e 6e 5e | 5e. 4s 3e 3e | 3e 3e 3e 3s 4s",
    '5q. 4s 3s | 2e 2e 2e 2s 3s | 4q. 3s 2s',
    "1e 1'q 6e | 5e. 4s 3e 4e | 3q 2q | 1h",
  ]),
  melody('london-bridge', 'London Bridge Is Falling Down', 'folk', 'major', [2, 4], [
    '5e. 6s 5e 4e | 3e 4e 5q | 2e 3e 4q | 3e 4e 5q',
    '5e. 6s 5e 4e | 3e 4e 5q | 2q 5q | 3e 1q.',
  ]),
  melody('au-clair', 'Au clair de la lune', 'folk', 'major', [4, 4], [
    '1q 1q 1q 2q | 3h 2h | 1q 3q 2q 2q | 1w',
    '1q 1q 1q 2q | 3h 2h | 1q 3q 2q 2q | 1w',
    '2q 2q 2q 2q | 6,h 6,h | 2q 1q 7,q 6,q | 5,w',
    '1q 1q 1q 2q | 3h 2h | 1q 3q 2q 2q | 1w',
  ]),
  melody('yankee-doodle', 'Yankee Doodle', 'folk', 'major', [2, 4], [
    '1e 1e 2e 3e | 1e 3e 2e 5,e | 1e 1e 2e 3e | 1q 7,e 5,e',
    '1e 1e 2e 3e | 4e 3e 2e 1e | 7,e 5,e 6,e 7,e | 1q 1q',
  ]),
  melody('we-three-kings', 'We Three Kings', 'christmas', 'minor', [3, 8], [
    '5q 4e | 3q 1e | 2e 3e 2e | 1q. | 5q 4e | 3q 1e | 2e 3e 2e | 1q.',
    '3q 3e | 4q 4e | 5q 5e | 7e 6e 5e | 4e 5e 4e | 3q 2e | 1q.',
  ]),
  melody('old-macdonald', 'Old MacDonald Had a Farm', 'folk', 'major', [4, 4], [
    '1q 1q 1q 5,q | 6,q 6,q 5,h | 3q 3q 2q 2q | 1h. 5,q',
    '1q 1q 1q 5,q | 6,q 6,q 5,h | 3q 3q 2q 2q | 1w',
  ]),
  melody('row-your-boat', 'Row, Row, Row Your Boat', 'folk', 'major', [6, 8], [
    '1q. 1q. | 1q 2e 3q. | 3q 2e 3q 4e | 5h.',
    "1'e 1'e 1'e 5e 5e 5e | 3e 3e 3e 1e 1e 1e | 5q 4e 3q 2e | 1h.",
  ]),
  melody('god-rest-ye', 'God Rest Ye Merry, Gentlemen', 'christmas', 'minor', [4, 4], [
    '1q | 1q 5q 5q 4q | 3q 2q 1q 7,q | 1q 2q 3q 4q | 5h. 1q',
    '1q 5q 5q 4q | 3q 2q 1q 7,q | 1q 2q 3q 4q | 5h. 5q',
    "6q 4q 5q 6q | 7q 1'q 5q 4q | 3q 1q 2q 3q | 4h 3q 4q",
    '5h 6q 5q | 5q 4q 3q 2q | 1h 3e 2e 1q | 4h 3q 4q',
    "5q 6q 7q 1'q | 5q 4q 3q 2q | 1h.",
  ]),
  melody('oh-susanna', 'Oh! Susanna', 'folk', 'major', [2, 4], [
    '1s 2s | 3e 5e 5e 6e | 5e 3e 1e. 2s | 3e 3e 2e 1e | 2q. 1s 2s',
    '3e 5e 5e. 6s | 5e 3e 1e. 2s | 3e 3e 2e 2e | 1h',
    '4q 4q | 6e 6q 6e | 5e 5e 3e 1e | 2q. 1s 2s',
    '3e 5e 5e. 6s | 5e 3e 1e. 2s | 3e 3e 2e 2e | 1q.',
  ]),
  melody('o-come-emmanuel', 'O Come, O Come, Emmanuel', 'christmas', 'minor', [4, 4], [
    '1q | 3q 5q 5q 5q | 4q 6q 5q 4q | 3h. 4q',
    '5q 3q 1q 3q | 4q 2q 1q 7,q | 1h. 4q',
    '4q 1q 1q 2q | 3h 2q 1q | 7,h. 3q',
    '4q 5q 5q 5q | 4q 6q 5q 4q | 3h. 7q',
    '7h. 5q | 5h. 5q | 4q 6q 5q 4q | 3h. 4q',
    '5q 3q 1q 3q | 4q 2q 1q 7,q | 1h.',
  ]),
];

/** Every key from A3 to A5 in turn, for checking that a real piano is heard right. */
export const ALL_NOTES = melody('all-notes', 'All notes, A3 to A5', 'exercises', 'major', [4, 4], [
  '6,q #6,q 7,q 1q | #1q 2q #2q 3q',
  "4q #4q 5q #5q | 6q #6q 7q 1'q",
  "#1'q 2'q #2'q 3'q | 4'q #4'q 5'q #5'q | 6'w",
], 'C-major');

export function melodyById(id: string): Melody {
  const found = [ALL_NOTES, ...MELODIES].find((m) => m.id === id);
  if (!found) throw new Error(`Unknown melody: ${id}`);
  return found;
}

/** The next tune in the menu, starting over after the last. */
export const nextMelody = (current: Melody): Melody =>
  MELODIES[(MELODIES.indexOf(current) + 1) % MELODIES.length];

/** The key a melody opens in until another is chosen. */
export const defaultKeyId = ({ home, mode }: Melody) => home ?? (mode === 'major' ? 'C-major' : 'A-minor');
