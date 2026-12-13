/**
 * Just enough music theory for the drills: note names to pitch classes, and
 * chord symbols spelled out as semitones above the root's pitch class.
 */

const NATURALS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "F#" -> 6, "Bb" -> 10. Returns null for anything that isn't a note name. */
export function pitchClass(note: string): number | null {
  const m = /^([A-Ga-g])(#|b)?$/.exec(note.trim());
  if (!m) return null;
  const base = NATURALS[m[1].toUpperCase()];
  const shift = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return (base + shift + 12) % 12;
}

const CHORD_INTERVALS: Record<string, number[]> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  "7": [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
};

/**
 * The notes of a chord symbol like "Cmaj7" in root position, as semitones
 * from C (0 = C, so A minor is 9, 12, 16). Null for symbols it doesn't know.
 */
export function chordNotes(name: string): { notes: number[]; root: number } | null {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  const root = m ? pitchClass(m[1]) : null;
  const intervals = m ? CHORD_INTERVALS[m[2]] : undefined;
  if (root === null || !intervals) return null;
  return { notes: intervals.map((i) => root + i), root };
}
