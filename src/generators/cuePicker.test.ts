import { describe, expect, it } from "vitest";
import { cuePicker } from "./cuePicker";

describe("cuePicker", () => {
  it("uses the item's own cue when there is one", () => {
    const config = { pool: ["SSS", "HA"], cues: { SSS: "Slow hiss", HA: "Staccato pulses" } };
    for (let i = 0; i < 20; i++) {
      const p = cuePicker({ config });
      expect(p.detail).toBe(config.cues[p.label as "SSS" | "HA"]);
    }
  });

  it("draws the detail from patterns otherwise", () => {
    const config = { pool: ["EE", "AH"], patterns: ["Short burst", "Hold 4 beats"] };
    for (let i = 0; i < 20; i++) {
      expect(config.patterns).toContain(cuePicker({ config }).detail);
    }
  });

  it("sticks to the selected items and avoids an immediate repeat", () => {
    const config = { pool: ["EE", "AH", "OO"], patterns: ["x"] };
    for (let i = 0; i < 20; i++) {
      expect(cuePicker({ config, selectedPool: ["EE", "AH"] }, "EE").label).toBe("AH");
    }
  });

  it("copes with an empty pool", () => {
    expect(cuePicker({ config: {} }).label).toBe("?");
  });
});

describe("cuePicker tabs", () => {
  const tab = ["e|--|", "B|--|", "G|--|", "D|--|", "A|--|", "E|-0|"];

  it("marks tab_key as the root", () => {
    const p = cuePicker({ config: { pool: ["GALLOP"], tabs: { GALLOP: tab }, tab_key: "E" } });
    expect(p.tab).toEqual(tab);
    expect(p.tabRoot).toBe(4);
  });

  it("marks the item as the root when it's a note name and there's no tab_key", () => {
    expect(cuePicker({ config: { pool: ["G"], tabs: { G: tab } } }).tabRoot).toBe(7);
    expect(cuePicker({ config: { pool: ["DOWN"], tabs: { DOWN: tab } } }).tabRoot).toBeUndefined();
  });

  it("has no root without a tab", () => {
    expect(cuePicker({ config: { pool: ["G"] } }).tabRoot).toBeUndefined();
  });
});
