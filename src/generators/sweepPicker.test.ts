import { describe, expect, it } from "vitest";
import { SWEEP_MOTIONS, SWEEP_SHAPES, placeSweep, sweepPicker, sweepStrokes } from "./sweepPicker";
import { OPEN_STRINGS } from "@/lib/fretboard";
import { parseTab } from "@/lib/tabParser";
import { pitchClass } from "@/lib/theory";
import { skillsFromMigrations } from "@/test/skillsFromMigrations";

const ROOTS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

describe("sweep shapes", () => {
  it.each(Object.entries(SWEEP_SHAPES))("%s spells its triad on every root, in one hand position", (_, shape) => {
    const triad = shape.quality === "minor" ? [0, 3, 7] : [0, 4, 7];
    for (const root of ROOTS) {
      const notes = placeSweep(shape, root)!;
      const pitches = notes.map((n) => OPEN_STRINGS.guitar[n.string] + n.fret);
      const rootPc = pitchClass(root)!;
      expect(pitches.map((p) => (((p - rootPc) % 12) + 12) % 12).every((i) => triad.includes(i)), root).toBe(true);
      expect((pitches[0] - rootPc) % 12, `${root} starts on the root`).toBe(0);
      expect(pitches, `${root} climbs`).toEqual([...pitches].sort((a, b) => a - b));

      const frets = notes.map((n) => n.fret);
      expect(Math.min(...frets), root).toBeGreaterThanOrEqual(1);
      expect(Math.max(...frets), root).toBeLessThanOrEqual(22);
      expect(Math.max(...frets) - Math.min(...frets), root).toBeLessThanOrEqual(5);
    }
  });

  it("puts the classic shapes where guitarists know them", () => {
    expect(placeSweep(SWEEP_SHAPES.MIN5, "A")!.map((n) => n.fret)).toEqual([12, 15, 14, 14, 13, 12, 17]);
    expect(placeSweep(SWEEP_SHAPES.MAJ5, "C")!.map((n) => n.fret)).toEqual([15, 14, 12, 13, 12, 15]);
    expect(placeSweep(SWEEP_SHAPES.MIN3, "A")!.map((n) => n.fret)).toEqual([14, 13, 12, 17]);
  });
});

describe("sweepStrokes", () => {
  it("sweeps down going up, hammers and pulls on the top string, and sweeps up coming back", () => {
    const notes = placeSweep(SWEEP_SHAPES.MIN3, "A")!;
    const round = SWEEP_MOTIONS.ROUND.order(notes.length).map((i) => notes[i]);
    expect(sweepStrokes(round)).toEqual(["↓", "↓", "↓", "h", "p", "↑", "↑"]);
  });

  it("starts a descending sweep with an upstroke", () => {
    const notes = placeSweep(SWEEP_SHAPES.MIN5, "A")!;
    const down = SWEEP_MOTIONS.DOWN.order(notes.length).map((i) => notes[i]);
    expect(sweepStrokes(down)).toEqual(["↑", "p", "↑", "↑", "↑", "↑", "p"]);
  });
});

describe("sweepPicker", () => {
  it("draws the motion for a shape and the shape for a motion", () => {
    for (let i = 0; i < 20; i++) {
      const byShape = sweepPicker({ config: { pool: ["MAJ3"], motions: ["DOWN"], roots: ["D"] } });
      expect(byShape.detail).toContain("D major, 3-string shape, root on the G string at fret 7");
      expect(byShape.detail).toContain(SWEEP_MOTIONS.DOWN.text);
      expect(byShape.tabRoot).toBe(2);

      const byMotion = sweepPicker({ config: { pool: ["UP"], shapes: ["MIN5"], roots: ["A"], show_strokes: true } });
      expect(byMotion.detail).toContain("A minor, 5-string shape");
      expect(byMotion.detail).toContain("Strokes: ↓ h ↓ ↓ ↓ ↓ h");
    }
  });

  it("marks hammer-ons and pull-offs in the tab", () => {
    const p = sweepPicker({ config: { pool: ["ROUND"], shapes: ["MIN3"], roots: ["A"] } });
    expect(p.tab).toEqual([
      "e|--------12-h17-p12-------|",
      "B|-----13------------13----|",
      "G|--14------------------14-|",
      "D|-------------------------|",
      "A|-------------------------|",
      "E|-------------------------|",
    ]);
    const steps = parseTab(p.tab!.join("\n")).steps;
    expect(steps.map((s) => s.legato)).toEqual([false, false, false, true, true, false, false]);
  });

  it("keeps a top-three burst on the shape's top three strings", () => {
    const p = sweepPicker({ config: { pool: ["TOP3"], shapes: ["MIN6"], roots: ["A"] } });
    const strings = new Set(parseTab(p.tab!.join("\n")).steps.flatMap((s) => s.notes.map((n) => n.string)));
    expect([...strings].sort()).toEqual([3, 4, 5]);
  });

  it("only uses shapes and motions it knows in the skills", () => {
    for (const [id, skill] of skillsFromMigrations()) {
      if (skill.generator !== "sweep_picker") continue;
      const c = skill.config;
      const named = [...(c.pool as string[]), ...((c.shapes as string[]) ?? []), ...((c.motions as string[]) ?? [])];
      for (const name of named) expect(name in SWEEP_SHAPES || name in SWEEP_MOTIONS, `${id}: ${name}`).toBe(true);
      for (const root of (c.roots as string[]) ?? []) expect(pitchClass(root), `${id}: ${root}`).not.toBeNull();
    }
  });
});
