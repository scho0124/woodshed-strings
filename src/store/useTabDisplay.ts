import { create } from "zustand";

/**
 * How tabs, fretboard shapes and chord diagrams draw their notes: a size and
 * a highlight color. An app setting, saved in this browser's storage.
 */
export type TabSize = "standard" | "large";
export type NoteColor = "classic" | "amber" | "teal" | "green" | "pink" | "blue";

const INK = "#F3EEE4";
const AMBER = "#E3A458";

export interface NotePalette {
  label: string;
  /** Fret numbers in tabs and the dots on fretboard shapes. */
  note: string;
  /** Root notes in both, picked to stand apart from `note`. */
  root: string;
  rootName: string;
  /** Finger dots and barres on chord diagrams. */
  chord: string;
}

/** Every color here is light enough for dark finger numbers drawn on top. */
export const NOTE_COLORS: Record<NoteColor, NotePalette> = {
  classic: { label: "Classic", note: INK, root: AMBER, rootName: "amber", chord: AMBER },
  amber: { label: "Amber", note: AMBER, root: INK, rootName: "white", chord: AMBER },
  teal: { label: "Teal", note: "#5CC8BE", root: AMBER, rootName: "amber", chord: "#5CC8BE" },
  green: { label: "Green", note: "#8FD17E", root: AMBER, rootName: "amber", chord: "#8FD17E" },
  pink: { label: "Pink", note: "#F28DB2", root: AMBER, rootName: "amber", chord: "#F28DB2" },
  blue: { label: "Blue", note: "#8CB8F2", root: AMBER, rootName: "amber", chord: "#8CB8F2" },
};

/** Text drawn on a colored dot. */
export const ON_NOTE = "#14120F";

interface TabDisplay {
  size: TabSize;
  color: NoteColor;
  setSize: (size: TabSize) => void;
  setColor: (color: NoteColor) => void;
}

const KEY = "woodshed.tabDisplay";

function load(): Pick<TabDisplay, "size" | "color"> {
  const fallback = { size: "standard" as const, color: "classic" as const };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      size: saved.size === "large" ? "large" : fallback.size,
      color: saved.color in NOTE_COLORS ? saved.color : fallback.color,
    };
  } catch {
    return fallback;
  }
}

function save(state: Pick<TabDisplay, "size" | "color">) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ size: state.size, color: state.color }));
  } catch {
    // Storage can be unavailable; the setting then lasts until the app closes.
  }
}

export const useTabDisplay = create<TabDisplay>((set, get) => ({
  ...load(),
  setSize: (size) => {
    set({ size });
    save(get());
  },
  setColor: (color) => {
    set({ color });
    save(get());
  },
}));

/** The current size and the palette for the current color. */
export function useNotePalette(): { size: TabSize; palette: NotePalette } {
  const size = useTabDisplay((s) => s.size);
  const color = useTabDisplay((s) => s.color);
  return { size, palette: NOTE_COLORS[color] };
}
