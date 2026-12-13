import type { Generator } from "./types";
import { pickFromPool } from "./pickFromPool";
import { OPEN_STRINGS, writeTab, type FretNote } from "@/lib/fretboard";
import { pitchClass } from "@/lib/theory";

/** One movable sweep arpeggio. Strings count from 0 = low E. */
export interface SweepShape {
  quality: "minor" | "major";
  /** The string the shape's lowest root sits on. */
  rootString: number;
  /** [string, frets from the root's fret], lowest note first. */
  notes: [number, number][];
}

/**
 * The shapes, each one note per string except where the top (or bottom)
 * string takes a second note, played as a hammer-on going up and a pull-off
 * coming down. The number is how many strings the shape sweeps across.
 */
export const SWEEP_SHAPES: Record<string, SweepShape> = {
  // Root on G: 14-13-12-17 for A minor.
  MIN3: { quality: "minor", rootString: 3, notes: [[3, 0], [4, -1], [5, -2], [5, 3]] },
  // Root on D: 7-9-10-8-12 for A minor.
  MIN4: { quality: "minor", rootString: 2, notes: [[2, 0], [3, 2], [4, 3], [5, 1], [5, 5]] },
  // Root on A: 12-15-14-14-13-12-17 for A minor.
  MIN5: { quality: "minor", rootString: 1, notes: [[1, 0], [1, 3], [2, 2], [3, 2], [4, 1], [5, 0], [5, 5]] },
  // Root on low E: 5-8-7-7-5-5-5-8 for A minor.
  MIN6: { quality: "minor", rootString: 0, notes: [[0, 0], [0, 3], [1, 2], [2, 2], [3, 0], [4, 0], [5, 0], [5, 3]] },
  // Root on G: 14-14-12-17 for A major.
  MAJ3: { quality: "major", rootString: 3, notes: [[3, 0], [4, 0], [5, -2], [5, 3]] },
  // Root on D: 12-11-10-10-14 for D major.
  MAJ4: { quality: "major", rootString: 2, notes: [[2, 0], [3, -1], [4, -2], [5, -2], [5, 2]] },
  // Root on A: 15-14-12-13-12-15 for C major.
  MAJ5: { quality: "major", rootString: 1, notes: [[1, 0], [2, -1], [3, -3], [4, -2], [5, -3], [5, 0]] },
  // Root on low E: 3-7-5-5-4-3-3-7 for G major.
  MAJ6: { quality: "major", rootString: 0, notes: [[0, 0], [0, 4], [1, 2], [2, 2], [3, 1], [4, 0], [5, 0], [5, 4]] },
};

/** How to sweep a shape: the order of its notes (0 = lowest) and what to listen for. */
export interface SweepMotion {
  text: string;
  order: (count: number) => number[];
  /** Only the notes on the shape's top three strings: a short burst for solos. */
  top3?: boolean;
}

const up = (n: number) => [...Array(n).keys()];
const down = (n: number) => up(n).reverse();
const round = (n: number) => [...up(n), ...down(n).slice(1)];

export const SWEEP_MOTIONS: Record<string, SweepMotion> = {
  // Picking: the same shape, a different stroke each rep.
  UP: { text: "Up only: one downstroke that falls through the strings, one note per click subdivision, then reset", order: up },
  DOWN: { text: "Down only: one upstroke back across the strings, with the pick at the same angle as on the way up", order: down },
  ROUND: { text: "Up and back down without stopping. Lift each finger as the next note sounds so nothing rings together", order: round },
  TWICE: {
    text: "The round trip twice with no gap. The turnaround at each end is where the timing slips",
    order: (n) => [...round(n), ...round(n).slice(1)],
  },
  // Bursts: short pieces of a shape to loop, the way sweeps turn up in solos.
  TOP3: { text: "Top three strings up and back, four times without a gap", order: round, top3: true },
  STAB: { text: "Top three strings up as a quick triplet, then a beat of rest. Four times", order: up, top3: true },
  LAND: { text: "Sweep up the whole shape and land on the top note with vibrato for a full beat", order: up },
  DIVE: { text: "Start on the top note, sweep down and land on the root. Let the root ring for a beat", order: down },
};

const STRING_NAMES = ["low E", "A", "D", "G", "B", "high E"];

/** The shape moved to `root`, at the lowest fret where every note is fretted. */
export function placeSweep(shape: SweepShape, root: string): FretNote[] | null {
  const pc = pitchClass(root);
  if (pc === null) return null;
  const open = OPEN_STRINGS.guitar[shape.rootString];
  let rootFret = (((pc - open) % 12) + 12) % 12;
  const lowest = Math.min(...shape.notes.map(([, f]) => f));
  if (rootFret + lowest < 1) rootFret += 12;
  return shape.notes.map(([string, f]) => ({ string, fret: rootFret + f }));
}

/**
 * The pick stroke for each note in order: ↓ when the next string is higher,
 * ↑ when it's lower, h and p for a second note on the same string.
 */
export function sweepStrokes(notes: FretNote[]): string[] {
  return notes.map((note, i) => {
    const prev = notes[i - 1];
    if (prev) {
      if (prev.string === note.string) return note.fret > prev.fret ? "h" : "p";
      return note.string > prev.string ? "↓" : "↑";
    }
    // The first note is picked in the direction the sweep is heading.
    const ahead = notes.find((n) => n.string !== note.string);
    return ahead && ahead.string < note.string ? "↑" : "↓";
  });
}

/**
 * A sweep arpeggio, written out as tab. Each pool item is either a shape in
 * SWEEP_SHAPES or a motion in SWEEP_MOTIONS, and the other half is drawn from
 * `config.motions` or `config.shapes`. So a pool of shapes drills the neck
 * (the same stroke on every shape) and a pool of motions drills the picking
 * hand (the same few shapes, a different stroke each time). The root comes
 * from `config.roots`, so shapes move around the neck. `config.show_strokes`
 * adds the pick strokes to the instruction.
 */
export const sweepPicker: Generator = (input, previousLabel) => {
  const label = pickFromPool(input, previousLabel);
  if (!label) return { label: "?" };
  const config = input.config;
  const random = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];

  const shapeName = SWEEP_SHAPES[label] ? label : random((config.shapes as string[] | undefined) ?? ["MIN3"]);
  const motionName = SWEEP_MOTIONS[label] ? label : random((config.motions as string[] | undefined) ?? ["ROUND"]);
  const shape = SWEEP_SHAPES[shapeName];
  const motion = SWEEP_MOTIONS[motionName];
  const root = random((config.roots as string[] | undefined) ?? ["A"]);
  const placed = shape && motion ? placeSweep(shape, root) : null;
  if (!placed) return { label };

  const strings = [...new Set(placed.map((n) => n.string))];
  const notes = motion.top3 ? placed.filter((n) => strings.slice(-3).includes(n.string)) : placed;
  const played = motion.order(notes.length).map((i) => notes[i]);
  const strokes = sweepStrokes(played);

  const rootFret = placed[0].fret;
  const where = `${root} ${shape.quality}, ${strings.length}-string shape, root on the ${STRING_NAMES[shape.rootString]} string at fret ${rootFret}`;
  const detail = [where, motion.text, config.show_strokes ? `Strokes: ${strokes.join(" ")}` : null]
    .filter(Boolean)
    .join(". ");

  return {
    label,
    detail,
    tab: writeTab(
      "guitar",
      played.map((n, i) => [{ string: n.string, text: (/[hp]/.test(strokes[i]) ? strokes[i] : "") + n.fret }]),
    ),
    tabRoot: pitchClass(root)!,
  };
};
