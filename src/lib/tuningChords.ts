import { CHORD_SHAPES, type ChordShape } from "./chordShapes";
import { pitchClass } from "./theory";
import { findTuning } from "./tunings";

/**
 * Guitar chord shapes per tuning, for drills that let the player pick one.
 * Shapes use the ChordShape layout from chordShapes.ts (low string first).
 * Tunings that keep standard's intervals (half and whole step down) reuse
 * the standard shapes: the player fingers a G shape and it sounds lower, so
 * `transpose` says by how much. Every shape's notes are checked against its
 * name in tuningChords.test.ts.
 */
export interface ChordTuning {
  /** A name from TUNINGS in tunings.ts. */
  name: string;
  shapes: Record<string, ChordShape>;
  /** Semitones the shapes sound away from their names (-1 for half step down). */
  transpose: number;
  /** Chords picked for a new session in this tuning. */
  defaults: string[];
}

const s = (frets: number[], fingers: number[], baseFret = 1): ChordShape => ({ frets, fingers, baseFret });

/** Shapes that never use the low string, so they work the same in drop D. */
const LOW_STRING_FREE = ["A", "Am", "A7", "Am7", "Asus2", "Asus4", "C", "Cmaj7", "Cadd9", "Bm"];

const DROP_D: Record<string, ChordShape> = {
  ...Object.fromEntries(LOW_STRING_FREE.map((name) => [name, CHORD_SHAPES[name]])),
  // The D family gets the open low D under it.
  D: s([0, 0, 0, 2, 3, 2], [0, 0, 0, 1, 3, 2]),
  Dm: s([0, 0, 0, 2, 3, 1], [0, 0, 0, 2, 3, 1]),
  Dsus2: s([0, 0, 0, 2, 3, 0], [0, 0, 0, 1, 3, 0]),
  Dsus4: s([0, 0, 0, 2, 3, 3], [0, 0, 0, 1, 3, 4]),
  D7: s([0, 0, 0, 2, 1, 2], [0, 0, 0, 2, 1, 3]),
  // Chords rooted on the low string need it two frets higher than in standard.
  E: s([2, 2, 2, 1, 0, 0], [2, 3, 4, 1, 0, 0]),
  Em: s([2, 2, 2, 0, 0, 0], [1, 1, 1, 0, 0, 0]),
  G: s([5, 5, 5, 4, 3, 3], [3, 3, 3, 2, 1, 1], 3),
  // One-finger power chords: the index lies across the bottom three strings.
  D5: s([0, 0, 0, -1, -1, -1], [0, 0, 0, 0, 0, 0]),
  E5: s([2, 2, 2, -1, -1, -1], [1, 1, 1, 0, 0, 0]),
  F5: s([3, 3, 3, -1, -1, -1], [1, 1, 1, 0, 0, 0]),
  G5: s([5, 5, 5, -1, -1, -1], [1, 1, 1, 0, 0, 0], 5),
  A5: s([7, 7, 7, -1, -1, -1], [1, 1, 1, 0, 0, 0], 7),
};

const OPEN_G: Record<string, ChordShape> = {
  G: s([0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]),
  G7: s([-1, 0, 0, 0, 0, 3], [0, 0, 0, 0, 0, 1]),
  Gsus4: s([-1, 0, 0, 0, 1, 0], [0, 0, 0, 0, 1, 0]),
  // The open-G move: one finger barring the top five strings, slid up the neck.
  C: s([-1, 5, 5, 5, 5, 5], [0, 1, 1, 1, 1, 1], 5),
  D: s([-1, 7, 7, 7, 7, 7], [0, 1, 1, 1, 1, 1], 7),
  Em: s([2, 0, 2, 0, 0, 2], [1, 0, 2, 0, 0, 3]),
  Am: s([-1, -1, 2, 2, 1, 2], [0, 0, 2, 3, 1, 4]),
};

const OPEN_D: Record<string, ChordShape> = {
  D: s([0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]),
  Dsus4: s([0, 0, 0, 1, 0, 0], [0, 0, 0, 1, 0, 0]),
  G: s([5, 5, 5, 5, 5, 5], [1, 1, 1, 1, 1, 1], 5),
  A: s([7, 7, 7, 7, 7, 7], [1, 1, 1, 1, 1, 1], 7),
  Bm: s([-1, 2, 0, 0, 2, 0], [0, 1, 0, 0, 2, 0]),
  Em: s([-1, -1, 2, 1, 2, 2], [0, 0, 2, 1, 3, 4]),
};

const DADGAD: Record<string, ChordShape> = {
  Dsus4: s([0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]),
  D5: s([0, 0, 0, 2, 0, 0], [0, 0, 0, 1, 0, 0]),
  D: s([0, 0, 4, 2, 0, 0], [0, 0, 3, 1, 0, 0]),
  G: s([5, 2, 0, 0, 2, 0], [3, 1, 0, 0, 2, 0], 2),
  Asus4: s([-1, 0, 2, 2, 0, 0], [0, 0, 1, 2, 0, 0]),
  A: s([-1, 0, 2, 2, 4, 2], [0, 0, 1, 1, 3, 1]),
  Bm7: s([-1, 2, 0, 2, 0, 4], [0, 1, 0, 2, 0, 4]),
  Em7: s([2, 2, 0, 0, 2, 0], [1, 2, 0, 0, 3, 0]),
  Cadd9: s([-1, 3, 0, 0, 3, 2], [0, 2, 0, 0, 3, 1]),
};

/** Open shapes that make a good first pool: plenty of one-finger changes between them. */
const STANDARD_DEFAULTS = [
  "E", "A", "D", "G", "C", "Am", "Em", "Dm",
  "E7", "A7", "D7", "G7", "Am7", "Cmaj7", "Asus2", "Dsus2", "Cadd9",
];

export const CHORD_TUNINGS: ChordTuning[] = [
  { name: "Standard", shapes: CHORD_SHAPES, transpose: 0, defaults: STANDARD_DEFAULTS },
  { name: "Half step down", shapes: CHORD_SHAPES, transpose: -1, defaults: STANDARD_DEFAULTS },
  { name: "Whole step down", shapes: CHORD_SHAPES, transpose: -2, defaults: STANDARD_DEFAULTS },
  { name: "Drop D", shapes: DROP_D, transpose: 0, defaults: Object.keys(DROP_D).filter((n) => !n.endsWith("5")) },
  { name: "Open G", shapes: OPEN_G, transpose: 0, defaults: Object.keys(OPEN_G) },
  { name: "Open D", shapes: OPEN_D, transpose: 0, defaults: Object.keys(OPEN_D) },
  { name: "DADGAD", shapes: DADGAD, transpose: 0, defaults: Object.keys(DADGAD) },
];

export function chordTuning(name: string | undefined): ChordTuning {
  return CHORD_TUNINGS.find((t) => t.name === name) ?? CHORD_TUNINGS[0];
}

/** Open-string MIDI notes for a chord tuning, low string first. */
export function tuningStrings(tuning: ChordTuning): number[] {
  return findTuning(tuning.name)!.strings;
}

const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

/** The chord a shape sounds as, for tunings that move every string: "G" down a half step -> "Gb". */
export function soundingName(name: string, transpose: number): string {
  if (transpose === 0) return name;
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  const root = m ? pitchClass(m[1]) : null;
  if (root === null) return name;
  return FLAT_NAMES[(root + transpose + 120) % 12] + m![2];
}

/** Pitch classes a shape sounds in the given tuning, low string first, muted strings skipped. */
export function shapePitchClasses(shape: ChordShape, strings: number[]): number[] {
  return shape.frets.flatMap((fret, i) => (fret < 0 ? [] : [(strings[i] + fret) % 12]));
}
