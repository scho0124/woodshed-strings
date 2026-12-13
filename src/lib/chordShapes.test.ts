import { describe, expect, it } from "vitest";
import { CHORD_SHAPES, UKULELE_CHORD_SHAPES, chordTab } from "./chordShapes";
import { chordNotes, pitchClass } from "./theory";
import ukuleleSkillsSql from "../../src-tauri/migrations/0007_ukulele_skills.sql?raw";

const GCEA = [67, 60, 64, 69];
const EADGBE = [40, 45, 50, 55, 59, 64];

const pitchClasses = (notes: number[]) => [...new Set(notes.map((n) => n % 12))].sort((a, b) => a - b);

describe("ukulele chord shapes", () => {
  it.each(Object.entries(UKULELE_CHORD_SHAPES))("%s sounds the right notes", (name, shape) => {
    expect(shape.frets).toHaveLength(4);
    const played = shape.frets.map((fret, i) => GCEA[i] + fret);
    // Four strings can't hold every note of a 7th chord plus a doubled root, so
    // check the shape plays only chord tones and includes the root and 3rd.
    const spelled = chordNotes(name)!.notes;
    const chordTones = pitchClasses(spelled);
    for (const pc of pitchClasses(played)) expect(chordTones).toContain(pc);
    expect(pitchClasses(played)).toContain(spelled[0] % 12);
    expect(pitchClasses(played)).toContain(spelled[1] % 12);
  });

  it("covers every chord the ukulele skills can cue", () => {
    const pools = [...ukuleleSkillsSql.matchAll(/"instrument": "ukulele", "pool": (\[[^\]]*\])/g)].flatMap(
      (m) => JSON.parse(m[1]) as string[],
    );
    expect(pools.length).toBeGreaterThan(0);
    for (const chord of pools) expect(UKULELE_CHORD_SHAPES).toHaveProperty([chord]);
  });
});

const migrations = import.meta.glob<string>("../../src-tauri/migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

const sounded = (name: string) =>
  CHORD_SHAPES[name].frets.flatMap((fret, i) => (fret < 0 ? [] : [EADGBE[i] + fret]));

describe("guitar chord shapes", () => {

  it("Gmaj7 sounds the right notes", () => {
    expect(pitchClasses(sounded("Gmaj7"))).toEqual(pitchClasses(chordNotes("Gmaj7")!.notes));
  });

  it.each(["C9", "D9", "E9", "G9", "A9"])("%s sounds a full dominant 9th", (name) => {
    const root = pitchClass(name.slice(0, -1))!;
    expect(pitchClasses(sounded(name))).toEqual(pitchClasses([0, 4, 7, 10, 14].map((i) => root + i)));
  });

  it("covers every chord the guitar skills can cue", () => {
    const configs = Object.values(migrations).flatMap((sql) =>
      [...sql.matchAll(/'random_chord_picker',\s*'(\{[\s\S]*?\})'::jsonb/g)].map(
        (m) => JSON.parse(m[1].replace(/''/g, "'")) as { instrument?: string; pool: string[] },
      ),
    );
    const chords = configs.filter((c) => c.instrument !== "ukulele").flatMap((c) => c.pool);
    expect(chords.length).toBeGreaterThan(0);
    for (const chord of chords) expect(CHORD_SHAPES).toHaveProperty([chord]);
  });
});

describe("chordTab", () => {
  it("writes each rhythm character as a column on the chord's strings", () => {
    expect(chordTab("D", "C - B T x |")).toEqual([
      "e|--2-----2-x-|",
      "B|--3-----3-x-|",
      "G|--2-----2-x-|",
      "D|--0---0---x-|",
      "A|------------|",
      "E|------------|",
    ]);
  });

  it("uses the sus4 shape for S and slides in a fret below for s", () => {
    expect(chordTab("A", "S")).toEqual(chordTab("Asus4", "C"));
    expect(chordTab("E9", "s")![1]).toBe("B|--6-|");
  });

  it("gives up on unknown chords, missing sus4 shapes and unknown characters", () => {
    expect(chordTab("H7", "C")).toBeUndefined();
    expect(chordTab("Am", "S")).toBeUndefined();
    expect(chordTab("A", "C?")).toBeUndefined();
  });

  it.each(["Esus4", "Gsus4", "Csus4"])("%s sounds root, 4th and 5th", (name) => {
    const root = pitchClass(name[0])!;
    expect(pitchClasses(sounded(name))).toEqual(pitchClasses([0, 5, 7].map((i) => root + i)));
  });
});
