import type { GuitarPath, RoadmapVerdict, TabSummary } from "./types";

/** Self-reported experience. Sent to the model as written. */
export const EXPERIENCE_OPTIONS = ["Just starting", "Less than a year", "1–3 years", "3–10 years", "10+ years"];

export const VERDICT_COPY: Record<RoadmapVerdict, { title: string; text: string; border: string }> = {
  ready: { title: "You're ready for this one", text: "text-success", border: "border-success/50" },
  almost: { title: "Almost there", text: "text-rhythm", border: "border-rhythm/50" },
  not_yet: { title: "Build up to it first", text: "text-lead", border: "border-lead/50" },
};

// Partial so paths added later still get a search, just a less specific one.
const LESSON_WORDS: Partial<Record<GuitarPath, string>> = {
  rhythm: "guitar lesson",
  lead: "guitar solo lesson",
  bass: "bass lesson",
  ukulele: "ukulele tutorial",
};

export function songLabel(title: string, artist: string) {
  return artist.trim() ? `${title} – ${artist}` : title;
}

/** A YouTube search for lessons on a suggested song, so the player can check it's real. */
export function lessonSearchUrl(song: { title: string; artist: string }, path: GuitarPath) {
  const query = `${song.title} ${song.artist} ${LESSON_WORDS[path] ?? "lesson"}`.replace(/\s+/g, " ").trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

/** Songs from the tab library, offered as suggestions in the song field. */
export function tabSongOptions(tabs: TabSummary[] | undefined) {
  const labels = (tabs ?? []).map((t) => songLabel(t.title.trim(), t.artist.trim())).filter(Boolean);
  return Array.from(new Set(labels)).sort((a, b) => a.localeCompare(b));
}

/**
 * Whether the configured model is among the server's models. Ollama treats a
 * name without a tag as ":latest", so "qwen3" and "qwen3:latest" match.
 */
export function hasModel(models: string[], model: string) {
  const norm = (m: string) => (m.includes(":") ? m : `${m}:latest`).toLowerCase();
  return models.some((m) => norm(m) === norm(model.trim()));
}
