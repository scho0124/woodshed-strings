import { describe, expect, it } from "vitest";
import { hasModel, lessonSearchUrl, songLabel, tabSongOptions } from "./roadmap";
import type { TabSummary } from "./types";

function tab(title: string, artist: string): TabSummary {
  return {
    id: title,
    title,
    artist,
    tuning: "E Standard",
    capo: 0,
    file_name: "x.txt",
    mime_type: "text/plain",
    created_at: "2026-01-01T00:00:00Z",
  };
}

describe("songLabel", () => {
  it("leaves out a missing artist", () => {
    expect(songLabel("Blackbird", "The Beatles")).toBe("Blackbird – The Beatles");
    expect(songLabel("Blackbird", "  ")).toBe("Blackbird");
  });
});

describe("lessonSearchUrl", () => {
  it("searches YouTube for a lesson on the right instrument", () => {
    const url = lessonSearchUrl({ title: "Come As You Are", artist: "Nirvana" }, "bass");
    expect(url).toBe("https://www.youtube.com/results?search_query=Come%20As%20You%20Are%20Nirvana%20bass%20lesson");
  });

  it("copes with a missing artist", () => {
    const url = lessonSearchUrl({ title: "Riptide", artist: "" }, "ukulele");
    expect(decodeURIComponent(url.split("=")[1])).toBe("Riptide ukulele tutorial");
  });
});

describe("tabSongOptions", () => {
  it("lists each library song once, sorted", () => {
    expect(tabSongOptions([tab("Wonderwall", "Oasis"), tab("Creep", "Radiohead"), tab("Wonderwall", "Oasis")])).toEqual([
      "Creep – Radiohead",
      "Wonderwall – Oasis",
    ]);
    expect(tabSongOptions(undefined)).toEqual([]);
  });
});

describe("hasModel", () => {
  it("matches Ollama names with or without the latest tag", () => {
    expect(hasModel(["qwen3:8b", "llama3.2:latest"], "qwen3:8b")).toBe(true);
    expect(hasModel(["llama3.2:latest"], "llama3.2")).toBe(true);
    expect(hasModel(["qwen3:latest"], "qwen3:8b")).toBe(false);
  });

  it("matches LM Studio style ids", () => {
    expect(hasModel(["qwen/qwen3-8b"], "qwen/qwen3-8b")).toBe(true);
  });
});
