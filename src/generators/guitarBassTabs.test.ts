import { describe, expect, it } from "vitest";
import { GENERATORS } from ".";
import { lineTab, type Line } from "./linePicker";
import { parseTab } from "@/lib/tabParser";
import { CHORD_SHAPES, chordTab, type Strum } from "@/lib/chordShapes";
import { skillsFromMigrations } from "@/test/skillsFromMigrations";

const PATHS = ["rhythm", "lead", "bass"];
/** Drills with their own screen, which draw chord diagrams instead of tabs (see chordChanges.test.ts). */
const OWN_SCREEN = ["chord_change_drill"];
const guitarAndBass = [...skillsFromMigrations()].filter(
  ([, s]) => PATHS.includes(s.path) && !OWN_SCREEN.includes(s.generator),
);

describe("rhythm, lead and bass drills", () => {
  it("finds the skills", () => {
    expect(guitarAndBass.filter(([, s]) => s.path === "rhythm").length).toBeGreaterThanOrEqual(18);
    expect(guitarAndBass.length).toBeGreaterThanOrEqual(45);
  });

  it.each(guitarAndBass)("%s shows a tab for every item", (_, skill) => {
    const generate = GENERATORS[skill.generator];
    expect(generate).toBeDefined();
    const config = skill.config;
    const strings = skill.path === "bass" ? 4 : 6;
    const check = (tab: string[] | null | undefined, what: string) => {
      expect(tab, what).toBeTruthy();
      const parsed = parseTab(tab!.join("\n"));
      expect(parsed.stringCount, what).toBe(strings);
      expect(parsed.unreadableLines, what).toEqual([]);
      // Muted scratches count: a scratch-only funk drill still shows its grip as a chord diagram.
      const notes = parsed.steps.flatMap((s) => s.notes);
      expect(notes.some((n) => n.fret !== null || n.technique === "dead"), what).toBe(true);
    };

    if (typeof config.chord_shape === "string") expect(CHORD_SHAPES).toHaveProperty([config.chord_shape]);

    for (const item of config.pool as string[]) {
      if (skill.generator === "line_picker") {
        const instrument = config.instrument === "guitar" ? "guitar" : "bass";
        for (const line of config.lines as Line[]) {
          const rootString = config.root_string as number | undefined;
          check(lineTab(instrument, item, line, config.open_strings !== false, rootString), `${item}: ${line.text}`);
        }
      } else if (skill.generator === "random_chord_picker") {
        const strums = config.strums as Strum[] | undefined;
        expect(strums?.length, "strums").toBeGreaterThan(0);
        for (const strum of strums!) check(chordTab(item, strum.rhythm), `${item}: ${strum.text}`);
      } else if (skill.generator === "scale_pattern_picker") {
        for (const position of (config.positions as number[] | undefined) ?? [1]) {
          const prompt = generate({ config: { ...config, positions: [position] }, selectedPool: [item] });
          check(prompt.tab, `${item}, position ${position}`);
        }
      } else {
        check(generate({ config, selectedPool: [item] }).tab, item);
      }
    }
  });

  it("marks a root on every cue tab", () => {
    for (const [id, skill] of guitarAndBass) {
      if (skill.generator !== "cue_picker") continue;
      for (const item of skill.config.pool as string[]) {
        expect(GENERATORS.cue_picker({ config: skill.config, selectedPool: [item] }).tabRoot, `${id} ${item}`).toBeDefined();
      }
    }
  });
});
