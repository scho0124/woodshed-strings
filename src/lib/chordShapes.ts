import { writeTab, type TabNote, type TabStep } from "./fretboard";

/**
 * Fretboard shapes for the diagram on the practice screen.
 * frets: one entry per string, in the order the diagram draws them left to right
 * (guitar: low E to high E; ukulele: G C E A). -1 = muted, 0 = open, N = fret.
 * fingers: the fretting-hand finger for each string, same order as frets.
 * 1 = index, 2 = middle, 3 = ring, 4 = pinky, 0 = no finger (open or muted).
 * The same finger on several strings at one fret is a barre.
 * baseFret: the fret the diagram starts drawing from (1 unless noted).
 * Chords without an entry here still work in a session — the practice
 * screen just falls back to showing the name without a diagram.
 */
export interface ChordShape {
  frets: number[];
  fingers: number[];
  baseFret: number;
}

export const CHORD_SHAPES: Record<string, ChordShape> = {
  E: { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0], baseFret: 1 },
  A: { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], baseFret: 1 },
  D: { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2], baseFret: 1 },
  G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3], baseFret: 1 },
  C: { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], baseFret: 1 },
  Am: { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], baseFret: 1 },
  Em: { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0], baseFret: 1 },
  Dm: { frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1], baseFret: 1 },
  F: { frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], baseFret: 1 },

  Bm: { frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], baseFret: 2 },
  B: { frets: [-1, 2, 4, 4, 4, 2], fingers: [0, 1, 2, 3, 4, 1], baseFret: 2 },
  "F#m": { frets: [2, 4, 4, 2, 2, 2], fingers: [1, 3, 4, 1, 1, 1], baseFret: 2 },
  "C#m": { frets: [-1, 4, 6, 6, 5, 4], fingers: [0, 1, 3, 4, 2, 1], baseFret: 4 },
  Gm: { frets: [3, 5, 5, 3, 3, 3], fingers: [1, 3, 4, 1, 1, 1], baseFret: 3 },

  E5: { frets: [0, 2, 2, -1, -1, -1], fingers: [0, 1, 2, 0, 0, 0], baseFret: 1 },
  A5: { frets: [-1, 0, 2, 2, -1, -1], fingers: [0, 0, 1, 2, 0, 0], baseFret: 1 },
  D5: { frets: [-1, -1, 0, 2, 3, -1], fingers: [0, 0, 0, 1, 3, 0], baseFret: 1 },
  G5: { frets: [3, 5, 5, -1, -1, -1], fingers: [1, 3, 4, 0, 0, 0], baseFret: 3 },
  C5: { frets: [-1, 3, 5, 5, -1, -1], fingers: [0, 1, 3, 4, 0, 0], baseFret: 3 },
  B5: { frets: [-1, 2, 4, 4, -1, -1], fingers: [0, 1, 3, 4, 0, 0], baseFret: 1 },

  E7: { frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0], baseFret: 1 },
  A7: { frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0], baseFret: 1 },
  D7: { frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3], baseFret: 1 },
  G7: { frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1], baseFret: 1 },
  Cmaj7: { frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0], baseFret: 1 },
  Am7: { frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0], baseFret: 1 },
  Dm7: { frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1], baseFret: 1 },
  Gmaj7: { frets: [3, 2, 0, 0, 0, 2], fingers: [3, 2, 0, 0, 0, 1], baseFret: 1 },

  // One movable 9th grip, root on the A string, for the funk skills.
  // Middle on the root, index one fret below, ring barring the top three strings.
  C9: { frets: [-1, 3, 2, 3, 3, 3], fingers: [0, 2, 1, 3, 3, 3], baseFret: 2 },
  D9: { frets: [-1, 5, 4, 5, 5, 5], fingers: [0, 2, 1, 3, 3, 3], baseFret: 4 },
  E9: { frets: [-1, 7, 6, 7, 7, 7], fingers: [0, 2, 1, 3, 3, 3], baseFret: 6 },
  G9: { frets: [-1, 10, 9, 10, 10, 10], fingers: [0, 2, 1, 3, 3, 3], baseFret: 9 },
  A9: { frets: [-1, 12, 11, 12, 12, 12], fingers: [0, 2, 1, 3, 3, 3], baseFret: 11 },

  Dsus2: { frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 3, 0], baseFret: 1 },
  Dsus4: { frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 3, 4], baseFret: 1 },
  Esus4: { frets: [0, 2, 2, 2, 0, 0], fingers: [0, 2, 3, 4, 0, 0], baseFret: 1 },
  Gsus4: { frets: [3, 3, 0, 0, 1, 3], fingers: [2, 3, 0, 0, 1, 4], baseFret: 1 },
  Csus4: { frets: [-1, 3, 3, 0, 1, 1], fingers: [0, 3, 4, 0, 1, 1], baseFret: 1 },
  Asus2: { frets: [-1, 0, 2, 2, 0, 0], fingers: [0, 0, 1, 2, 0, 0], baseFret: 1 },
  Asus4: { frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 0, 1, 2, 3, 0], baseFret: 1 },
  Cadd9: { frets: [-1, 3, 2, 0, 3, 0], fingers: [0, 2, 1, 0, 3, 0], baseFret: 1 },
  Gadd9: { frets: [3, 2, 0, 2, 0, 3], fingers: [2, 1, 0, 3, 0, 4], baseFret: 1 },
};

/** Standard GCEA ukulele shapes. The same chord names as guitar, different fingerings. */
export const UKULELE_CHORD_SHAPES: Record<string, ChordShape> = {
  C: { frets: [0, 0, 0, 3], fingers: [0, 0, 0, 3], baseFret: 1 },
  Am: { frets: [2, 0, 0, 0], fingers: [2, 0, 0, 0], baseFret: 1 },
  F: { frets: [2, 0, 1, 0], fingers: [2, 0, 1, 0], baseFret: 1 },
  G: { frets: [0, 2, 3, 2], fingers: [0, 1, 3, 2], baseFret: 1 },
  Dm: { frets: [2, 2, 1, 0], fingers: [2, 3, 1, 0], baseFret: 1 },
  Em: { frets: [0, 4, 3, 2], fingers: [0, 3, 2, 1], baseFret: 1 },
  A: { frets: [2, 1, 0, 0], fingers: [2, 1, 0, 0], baseFret: 1 },
  D: { frets: [2, 2, 2, 0], fingers: [1, 2, 3, 0], baseFret: 1 },

  Bb: { frets: [3, 2, 1, 1], fingers: [3, 2, 1, 1], baseFret: 1 },
  Gm: { frets: [0, 2, 3, 1], fingers: [0, 2, 3, 1], baseFret: 1 },
  Bm: { frets: [4, 2, 2, 2], fingers: [3, 1, 1, 1], baseFret: 2 },
  "F#m": { frets: [2, 1, 2, 0], fingers: [2, 1, 3, 0], baseFret: 1 },
  Cm: { frets: [0, 3, 3, 3], fingers: [0, 1, 1, 1], baseFret: 1 },

  C7: { frets: [0, 0, 0, 1], fingers: [0, 0, 0, 1], baseFret: 1 },
  G7: { frets: [0, 2, 1, 2], fingers: [0, 2, 1, 3], baseFret: 1 },
  A7: { frets: [0, 1, 0, 0], fingers: [0, 1, 0, 0], baseFret: 1 },
  D7: { frets: [2, 2, 2, 3], fingers: [1, 1, 1, 2], baseFret: 1 },
  E7: { frets: [1, 2, 0, 2], fingers: [1, 2, 0, 3], baseFret: 1 },
  Am7: { frets: [0, 0, 0, 0], fingers: [0, 0, 0, 0], baseFret: 1 },
  Cmaj7: { frets: [0, 0, 0, 2], fingers: [0, 0, 0, 2], baseFret: 1 },
};

export type ChordInstrument = "guitar" | "ukulele";

export function chordShape(name: string, instrument: ChordInstrument = "guitar"): ChordShape | undefined {
  return (instrument === "ukulele" ? UKULELE_CHORD_SHAPES : CHORD_SHAPES)[name];
}

export interface Barre {
  finger: number;
  fret: number;
  /** First and last string index the barre covers. */
  from: number;
  to: number;
}

/** A strum pattern for a guitar chord, as on randomChordPicker's `config.strums`. */
export interface Strum {
  text: string;
  /** One tab column per character, see chordTab. */
  rhythm: string;
}

/**
 * A strum pattern written out as tab on a guitar chord shape, one column per
 * character: C the whole chord, B its bass note, T its top three strings,
 * S its sus4 shape, s the chord one fret lower (to slide in from), x a muted
 * scratch across the chord's strings, - a rest and | a bar line. Spaces are
 * ignored. Undefined if the chord (or, for S, its sus4) has no guitar shape.
 */
export function chordTab(name: string, rhythm: string): string[] | undefined {
  const shape = CHORD_SHAPES[name];
  if (!shape) return undefined;
  const sounding = (frets: number[]) => frets.flatMap((fret, string) => (fret < 0 ? [] : [string]));
  const strings = sounding(shape.frets);
  const play = (frets: number[], on: number[]): TabNote[] =>
    on.map((string) => ({ string, text: String(frets[string]) }));

  const steps: TabStep[] = [];
  for (const ch of rhythm.replace(/\s/g, "")) {
    if (ch === "C") steps.push(play(shape.frets, strings));
    else if (ch === "B") steps.push(play(shape.frets, strings.slice(0, 1)));
    else if (ch === "T") steps.push(play(shape.frets, strings.slice(-3)));
    else if (ch === "s") steps.push(play(shape.frets.map((f) => (f > 0 ? f - 1 : f)), strings));
    else if (ch === "x") steps.push(strings.map((string) => ({ string, text: "x" })));
    else if (ch === "-") steps.push("rest");
    else if (ch === "|") steps.push("bar");
    else if (ch === "S") {
      const sus = CHORD_SHAPES[`${name}sus4`];
      if (!sus) return undefined;
      steps.push(play(sus.frets, sounding(sus.frets)));
    } else return undefined;
  }
  return writeTab("guitar", steps);
}

/** Fingers that hold down more than one string at the same fret. */
export function barres({ frets, fingers }: ChordShape): Barre[] {
  const found: Barre[] = [];
  fingers.forEach((finger, i) => {
    if (finger === 0) return;
    const existing = found.find((b) => b.finger === finger && b.fret === frets[i]);
    if (existing) existing.to = i;
    else if (fingers.some((f, j) => j > i && f === finger && frets[j] === frets[i])) {
      found.push({ finger, fret: frets[i], from: i, to: i });
    }
  });
  return found;
}
