import type { Generator } from "./types";
import { pickFromPool } from "./pickFromPool";
import { placeInBox, placeLine, writeTab, type NeckInstrument, type TabStep } from "@/lib/fretboard";
import { chordNotes, pitchClass } from "@/lib/theory";

/** One way to play over the root: the instruction, then the notes. */
export interface Line {
  text: string;
  /**
   * Semitones from the root (negative for below it); chord tones "R", "3",
   * "5", "7", "9", optionally shifted like "3-1" (a half step below the 3rd);
   * "-" for a rest, "x" for a muted ghost note and "|" for a bar line.
   */
  steps: (number | string)[];
}

const DEGREE = /^(R|3|5|7|9)([+-]\d+)?$/;

/**
 * The tab for a line over a root note or chord symbol (like "E" or "Dm7"),
 * in the lowest hand position it fits, or, with `rootString`, in the box with
 * the index finger on the root on that string (see placeInBox) when the line
 * fits there. Null if it can't be placed.
 */
export function lineTab(
  instrument: NeckInstrument,
  label: string,
  line: Line,
  allowOpen = true,
  rootString?: number,
): string[] | null {
  const m = /^([A-G][#b]?)(.*)$/.exec(label);
  const rootPc = m ? pitchClass(m[1]) : null;
  if (rootPc === null) return null;
  const chord = chordNotes(label)?.notes.map((k, _, notes) => k - notes[0]);

  const offsets: number[] = [];
  for (const step of line.steps) {
    if (typeof step === "number") {
      offsets.push(step);
      continue;
    }
    const d = DEGREE.exec(step);
    if (!d) continue;
    const tone = d[1] === "R" ? 0 : d[1] === "9" ? 14 : chord?.[{ 3: 1, 5: 2, 7: 3 }[d[1]]!];
    if (tone === undefined) return null;
    offsets.push(tone + Number(d[2] ?? 0));
  }

  const placed =
    (rootString !== undefined ? placeInBox(instrument, rootPc, offsets, rootString) : null) ??
    placeLine(instrument, rootPc, offsets, allowOpen);
  if (!placed) return null;

  let next = 0;
  let lastString = placed[0]?.string ?? 0;
  const steps: TabStep[] = line.steps.map((step) => {
    if (step === "|") return "bar";
    if (step === "-") return "rest";
    if (step === "x") return [{ string: lastString, text: "x" }];
    const note = placed[next++];
    lastString = note.string;
    return [{ string: note.string, text: String(note.fret) }];
  });
  return writeTab(instrument, steps);
}

/**
 * A root or chord from the pool and a random line from `config.lines`,
 * written out as tab. `config.instrument` is "bass" (the default) or
 * "guitar"; `config.open_strings: false` keeps lines to movable shapes.
 * `config.root_string` (0 = the lowest string) puts lines in the box most
 * players learn, with the index finger on the root on that string.
 */
export const linePicker: Generator = (input, previousLabel) => {
  const label = pickFromPool(input, previousLabel);
  const lines = (input.config.lines as Line[] | undefined) ?? [];
  if (!label || lines.length === 0) return { label: label ?? "?" };

  const instrument = input.config.instrument === "guitar" ? "guitar" : "bass";
  const allowOpen = input.config.open_strings !== false;
  const rootString = input.config.root_string as number | undefined;
  const line = lines[Math.floor(Math.random() * lines.length)];
  return {
    label,
    detail: line.text,
    tab: lineTab(instrument, label, line, allowOpen, rootString) ?? undefined,
    tabRoot: pitchClass(/^[A-G][#b]?/.exec(label)?.[0] ?? "") ?? undefined,
  };
};
