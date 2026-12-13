import { describe, expect, it } from "vitest";
import { pitchClass } from "./theory";
import { CHORD_TUNINGS, shapePitchClasses, soundingName, tuningStrings } from "./tuningChords";
import { findTuning } from "./tunings";

const INTERVALS: Record<string, number[]> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  "5": [0, 7],
  "7": [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  "9": [0, 4, 7, 10, 2],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 4, 7, 2],
};

/** A chord name's pitch classes, and the fifth, which a voicing may leave out. */
function spelling(name: string) {
  const m = /^([A-G][#b]?)(.*)$/.exec(name)!;
  const root = pitchClass(m[1])!;
  const notes = INTERVALS[m[2]].map((i) => (root + i) % 12);
  return { root, notes, fifth: (root + 7) % 12 };
}

describe("chord shapes for each tuning", () => {
  it.each(CHORD_TUNINGS.map((t) => [t.name, t] as const))("%s: every shape sounds its name", (_, tuning) => {
    // Half and whole step down share the standard shapes, named as fingered in standard.
    const strings = tuning.transpose === 0 ? tuningStrings(tuning) : findTuning("Standard")!.strings;
    for (const [name, shape] of Object.entries(tuning.shapes)) {
      expect(shape.frets, name).toHaveLength(strings.length);
      expect(shape.fingers, name).toHaveLength(strings.length);
      const sounded = new Set(shapePitchClasses(shape, strings));
      const { root, notes, fifth } = spelling(name);
      expect(sounded.has(root), `${name} has its root`).toBe(true);
      for (const pc of sounded) expect(notes, `${name} plays only chord tones`).toContain(pc);
      for (const pc of notes) if (pc !== fifth) expect(sounded.has(pc), `${name} has every tone but the fifth`).toBe(true);
    }
  });

  it.each(CHORD_TUNINGS.map((t) => [t.name, t] as const))("%s: shapes are playable as fingered", (_, tuning) => {
    for (const [name, { frets, fingers, baseFret }] of Object.entries(tuning.shapes)) {
      frets.forEach((fret, i) => {
        // A finger on every fretted string, and none on open or muted ones.
        expect(fingers[i] > 0, `${name} string ${i}`).toBe(fret > 0);
        if (fret > 0) expect(fret - baseFret, `${name} fits the diagram`).toBeLessThan(4);
      });
      const fretted = frets.filter((f) => f > 0);
      if (fretted.length) expect(Math.max(...fretted) - Math.min(...fretted), `${name} span`).toBeLessThanOrEqual(3);
      // One finger can't be at two frets at once.
      for (const finger of new Set(fingers.filter((f) => f > 0))) {
        expect(new Set(frets.filter((_, i) => fingers[i] === finger)).size, `${name} finger ${finger}`).toBe(1);
      }
    }
  });

  it("picks default chords that exist in each tuning", () => {
    for (const tuning of CHORD_TUNINGS) {
      expect(findTuning(tuning.name), tuning.name).toBeDefined();
      expect(tuning.defaults.length, tuning.name).toBeGreaterThanOrEqual(4);
      for (const name of tuning.defaults) expect(tuning.shapes, tuning.name).toHaveProperty([name]);
    }
  });
});

describe("soundingName", () => {
  it("names what a shape sounds like in a lowered tuning", () => {
    expect(soundingName("G", 0)).toBe("G");
    expect(soundingName("G", -1)).toBe("Gb");
    expect(soundingName("Am7", -1)).toBe("Abm7");
    expect(soundingName("C", -2)).toBe("Bb");
    expect(soundingName("F#m", -2)).toBe("Em");
  });
});
