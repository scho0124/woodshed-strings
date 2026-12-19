import { describe, expect, it } from "vitest";
import { CHORD_SHAPES } from "./chordShapes";
import {
  DEFAULT_LADDER,
  buildProgression,
  changeCost,
  changeTier,
  chordStrokes,
  drillLadder,
  fixedTierLadder,
  sessionLadder,
  gradeRun,
  levelChanges,
  progressionCosts,
  runBeats,
  strumsPerChord,
} from "./chordChanges";
import { CHORD_TUNINGS } from "./tuningChords";

const cost = (a: string, b: string) => changeCost(CHORD_SHAPES[a], CHORD_SHAPES[b]);

/** A seeded random source, so progressions are the same every run. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

describe("changeCost", () => {
  it("is zero for the same shape", () => {
    expect(cost("G", "G")).toBe(0);
  });

  it("counts adding or lifting one finger as one move", () => {
    expect(cost("Em", "E")).toBe(1);
    expect(cost("C", "Cmaj7")).toBe(1);
    expect(cost("Am7", "Am")).toBe(1);
  });

  it("counts the same grip moved across a string as one move", () => {
    expect(cost("E", "Am")).toBe(1);
    expect(cost("Am", "E")).toBe(1);
  });

  it("ranks the classic changes from easy to whole new shapes", () => {
    expect(changeTier(cost("Em", "E"))).toBe("easy");
    expect(changeTier(cost("Am", "C"))).toBe("easy");
    expect(changeTier(cost("D", "A"))).toBe("medium");
    expect(changeTier(cost("Em", "C"))).toBe("medium");
    expect(changeTier(cost("G", "C"))).toBe("hard");
    expect(changeTier(cost("Am", "F"))).toBe("hard");
  });

  it("counts a barre going on as more than a single finger", () => {
    expect(cost("Am", "F")).toBeGreaterThan(cost("Am", "C"));
  });
});

describe("buildProgression", () => {
  const standard = CHORD_TUNINGS[0];
  const pool = standard.defaults;

  it.each(["easy", "medium", "hard"] as const)("builds %s progressions from the default pool", (tier) => {
    for (let seed = 1; seed <= 20; seed++) {
      const chords = buildProgression(pool, standard.shapes, 4, tier, seeded(seed));
      expect(chords).toHaveLength(4);
      expect(new Set(chords).size).toBe(4);
      for (const c of progressionCosts(chords, standard.shapes)) expect(changeTier(c), chords.join(" ")).toBe(tier);
    }
  });

  it("finds tier-fitting progressions in every tuning's default pool", () => {
    for (const tuning of CHORD_TUNINGS) {
      const chords = buildProgression(tuning.defaults, tuning.shapes, 3, "easy", seeded(7));
      expect(chords, tuning.name).toHaveLength(3);
      const costs = progressionCosts(chords, tuning.shapes);
      expect(Math.max(...costs), `${tuning.name}: ${chords.join(" ")}`).toBeLessThanOrEqual(4);
    }
  });

  it("repeats chords only when the pool is smaller than the progression, never back to back", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const chords = buildProgression(["G", "C", "D"], CHORD_SHAPES, 6, "hard", seeded(seed));
      expect(chords).toHaveLength(6);
      chords.forEach((c, i) => expect(c).not.toBe(chords[(i + 1) % chords.length]));
    }
  });

  it("skips chords without a shape and gives up on a pool of one", () => {
    expect(buildProgression(["G", "Nope"], CHORD_SHAPES, 4, "easy")).toEqual(["G"]);
  });
});

describe("strumming", () => {
  it("restarts the bar pattern at each change", () => {
    expect(chordStrokes("folk", 4)).toBe("D-DU-UDU");
    expect(chordStrokes("folk", 2)).toBe("D-DU");
    expect(chordStrokes("folk", 8)).toBe("D-DU-UDUD-DU-UDU");
    expect(chordStrokes("upstrokes", 1)).toBe("-U");
  });

  it("counts strums between changes", () => {
    expect(strumsPerChord("quarters", 8)).toBe(8);
    expect(strumsPerChord("folk", 4)).toBe(6);
    expect(strumsPerChord("eighths", 1)).toBe(2);
  });
});

describe("the ladder", () => {
  it("gets harder on every step", () => {
    const order = { easy: 0, medium: 1, hard: 2 };
    for (let i = 1; i < DEFAULT_LADDER.length; i++) {
      const [a, b] = [DEFAULT_LADDER[i - 1], DEFAULT_LADDER[i]];
      expect(order[b.tier], `level ${i + 1}`).toBeGreaterThanOrEqual(order[a.tier]);
      expect(levelChanges(a, b).length, `level ${i + 1}`).toBeGreaterThan(0);
      if (b.tier === a.tier) {
        const harder =
          strumsPerChord(b.pattern, b.beats) < strumsPerChord(a.pattern, a.beats) ||
          b.bpmAdd > a.bpmAdd ||
          b.pattern !== a.pattern;
        expect(harder, `level ${i + 1}`).toBe(true);
      }
    }
  });

  it.each(["easy", "medium", "hard"] as const)("holds %s changes while the strumming climbs", (tier) => {
    const ladder = fixedTierLadder(DEFAULT_LADDER, tier);
    expect(ladder.every((l) => l.tier === tier)).toBe(true);
    expect(new Set(ladder.map((l) => `${l.pattern}|${l.beats}`)).size).toBe(ladder.length);
    expect(ladder[0]).toEqual({ tier, pattern: "quarters", beats: 8, bpmAdd: 0 });
    expect(ladder[ladder.length - 1]).toEqual({ tier, pattern: "eighths", beats: 1, bpmAdd: 16 });
    for (let i = 1; i < ladder.length; i++) {
      const [a, b] = [ladder[i - 1], ladder[i]];
      expect(b.beats, `level ${i + 1}`).toBeLessThanOrEqual(a.beats);
      expect(b.bpmAdd, `level ${i + 1}`).toBeGreaterThanOrEqual(a.bpmAdd);
      expect(levelChanges(a, b).length, `level ${i + 1}`).toBeGreaterThan(0);
    }
  });

  it("climbs the skill's own ladder unless a tier is held", () => {
    expect(sessionLadder(DEFAULT_LADDER, null)).toBe(DEFAULT_LADDER);
    expect(sessionLadder(DEFAULT_LADDER, "hard")).toEqual(fixedTierLadder(DEFAULT_LADDER, "hard"));
  });

  it("uses a skill's own ladder only when it is valid", () => {
    const own = [{ tier: "hard", pattern: "quarters", beats: 2, bpmAdd: 0 }];
    expect(drillLadder({ ladder: own })).toBe(own);
    expect(drillLadder({ ladder: [{ tier: "hard", pattern: "polka", beats: 2, bpmAdd: 0 }] })).toBe(DEFAULT_LADDER);
    expect(drillLadder({})).toBe(DEFAULT_LADDER);
  });

  it("moves up on a clean run and down after two misses in a row", () => {
    const n = DEFAULT_LADDER.length;
    expect(gradeRun({ level: 3, missStreak: 1 }, true, n)).toEqual({ level: 4, missStreak: 0 });
    expect(gradeRun({ level: n - 1, missStreak: 0 }, true, n)).toEqual({ level: n - 1, missStreak: 0 });
    expect(gradeRun({ level: 3, missStreak: 0 }, false, n)).toEqual({ level: 3, missStreak: 1 });
    expect(gradeRun({ level: 3, missStreak: 1 }, false, n)).toEqual({ level: 2, missStreak: 0 });
    expect(gradeRun({ level: 0, missStreak: 1 }, false, n)).toEqual({ level: 0, missStreak: 0 });
  });

  it("makes every run long enough to settle into", () => {
    expect(runBeats({ tier: "easy", pattern: "quarters", beats: 8, bpmAdd: 0 }, 4, 2)).toBe(64);
    expect(runBeats({ tier: "hard", pattern: "quarters", beats: 1, bpmAdd: 0 }, 2, 2)).toBe(16);
    expect(runBeats({ tier: "hard", pattern: "quarters", beats: 1, bpmAdd: 0 }, 3, 2)).toBe(18);
  });
});
