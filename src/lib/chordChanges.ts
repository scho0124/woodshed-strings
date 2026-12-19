import type { ChordShape } from "./chordShapes";

/**
 * The Chord Changes drill: a looping progression played to a click, with a
 * strum pattern between changes. A ladder of levels makes it harder one
 * step at a time: fewer strums before each change, faster tempos, harder
 * picking (eighth-note downstrokes, upstrokes only), and progressions whose
 * changes move the hand further, from adding a finger to a new hand shape.
 * Players can instead hold the changes at one tier and climb only the
 * strumming and tempo (fixedTierLadder).
 */

// ---------------------------------------------------------------------------
// How far the fretting hand moves between two shapes

export type ChangeTier = "easy" | "medium" | "hard";

export const TIER_LABELS: Record<ChangeTier, string> = {
  easy: "Small moves",
  medium: "Fingers travel",
  hard: "New hand shapes",
};

export const TIER_HINTS: Record<ChangeTier, string> = {
  easy: "Add or lift a finger, keep a finger anchored, or move the same shape across one string",
  medium: "Some fingers stay put while others move to new strings",
  hard: "The whole hand changes shape between chords",
};

/** Change costs up to this are easy; up to MEDIUM_MAX are medium; above that, hard. */
export const EASY_MAX = 2;
export const MEDIUM_MAX = 4;

/** Where one finger presses: its lowest string, and whether it lies across more than one. */
interface Spot {
  string: number;
  fret: number;
  barre: boolean;
}

function spots(shape: ChordShape): Map<number, Spot> {
  const found = new Map<number, Spot>();
  shape.fingers.forEach((finger, string) => {
    const fret = shape.frets[string];
    if (finger === 0 || fret <= 0) return;
    const spot = found.get(finger);
    if (!spot) found.set(finger, { string, fret, barre: false });
    else if (spot.fret === fret) spot.barre = true;
  });
  return found;
}

/** Putting a finger down, lifting one, or moving one at all. */
const MOVE = 1;
/** Each string or fret a moving finger travels. */
const STEP = 0.25;
/** Flattening a finger into a barre, or releasing one. */
const BARRE = 0.5;
/** Moving the whole hand across by a string, keeping its shape. */
const SHIFT = 1;

function costWithShift(a: Map<number, Spot>, b: Map<number, Spot>, shift: number): number {
  let total = shift === 0 ? 0 : SHIFT;
  for (const finger of [1, 2, 3, 4]) {
    const from = a.get(finger);
    const to = b.get(finger);
    if (!from && !to) continue;
    if (!from || !to) {
      total += MOVE + ((from ?? to)!.barre ? BARRE : 0);
      continue;
    }
    const strings = Math.abs(from.string + shift - to.string);
    const frets = Math.abs(from.fret - to.fret);
    const barreChange = from.barre !== to.barre;
    if (strings === 0 && frets === 0 && !barreChange) continue;
    total += MOVE + STEP * (strings + frets) + (barreChange ? BARRE : 0);
  }
  return total;
}

/**
 * How much the fretting hand does to change from shape a to shape b: 0 for
 * the same grip, 1 for adding or lifting one finger, more as fingers travel.
 * Moving the whole shape one string over counts as one move, so E to Am
 * (the same grip a string higher) is as easy as Em to E (add a finger).
 */
export function changeCost(a: ChordShape, b: ChordShape): number {
  const from = spots(a);
  const to = spots(b);
  return Math.min(...[0, -1, 1].map((shift) => costWithShift(from, to, shift)));
}

export function changeTier(cost: number): ChangeTier {
  return cost <= EASY_MAX ? "easy" : cost <= MEDIUM_MAX ? "medium" : "hard";
}

// ---------------------------------------------------------------------------
// Progressions

/** How far a change's cost is from the tier the level asks for. */
function missFromTier(cost: number, tier: ChangeTier): number {
  const [low, high] = tier === "easy" ? [0.5, EASY_MAX] : tier === "medium" ? [EASY_MAX, MEDIUM_MAX] : [MEDIUM_MAX, Infinity];
  // Hard levels can't go above, and an easy change of 0 (no move) is no drill at all.
  if (cost < low || (tier !== "easy" && cost === low)) return low - cost + 0.25;
  if (cost > high) return cost - high;
  return 0;
}

/** The cost of every change in a looping progression, including the last chord back to the first. */
export function progressionCosts(chords: string[], shapes: Record<string, ChordShape>): number[] {
  if (chords.length < 2) return [];
  return chords.map((chord, i) => changeCost(shapes[chord], shapes[chords[(i + 1) % chords.length]]));
}

/**
 * A looping progression of `length` chords from the pool whose changes fit
 * the tier as well as the pool allows. Chords don't repeat unless the pool
 * is smaller than the progression, and never twice in a row.
 */
export function buildProgression(
  pool: string[],
  shapes: Record<string, ChordShape>,
  length: number,
  tier: ChangeTier,
  random: () => number = Math.random,
  avoid?: string[],
): string[] {
  const usable = [...new Set(pool)].filter((name) => shapes[name]);
  if (usable.length < 2) return usable;
  const size = Math.max(2, length);
  const distinct = usable.length >= size;
  const avoidKey = avoid ? [...avoid].sort().join() : null;
  const isAvoided = (chords: string[]) => avoidKey !== null && [...chords].sort().join() === avoidKey;

  const miss = new Map<string, number>();
  for (const a of usable) for (const b of usable) miss.set(`${a}>${b}`, missFromTier(changeCost(shapes[a], shapes[b]), tier));
  const missOf = (a: string, b: string) => miss.get(`${a}>${b}`)!;

  const allowed = (chords: string[], c: string) =>
    c !== chords[chords.length - 1] &&
    (!distinct || !chords.includes(c)) &&
    // The loop wraps, so the last chord can't be the first one again.
    !(chords.length === size - 1 && c === chords[0]);
  const shuffled = (items: string[]) => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  // First, a random walk through progressions where every change fits the tier exactly.
  let exact: string[] | null = null;
  let visits = 0;
  const search = (chords: string[]): boolean => {
    if (++visits > 20000) return true;
    if (chords.length === size) {
      if (missOf(chords[size - 1], chords[0]) > 0) return false;
      exact = [...chords];
      // A different set of chords from last time, if the pool has one.
      return !isAvoided(chords);
    }
    for (const c of shuffled(usable)) {
      if (!allowed(chords, c)) continue;
      if (chords.length > 0 && missOf(chords[chords.length - 1], c) > 0) continue;
      if (search([...chords, c])) return true;
    }
    return false;
  };
  search([]);
  if (exact) return exact;

  // The pool has no exact fit: the closest of many random progressions.
  let best: string[] = [];
  let bestScore = Infinity;
  for (let attempt = 0; attempt < 1500; attempt++) {
    const chords: string[] = [];
    while (chords.length < size) {
      const options = usable.filter((c) => allowed(chords, c));
      if (options.length === 0) break;
      chords.push(options[Math.floor(random() * options.length)]);
    }
    if (chords.length < size) continue;
    const score =
      chords.reduce((sum, c, i) => sum + missOf(c, chords[(i + 1) % size]), 0) + (isAvoided(chords) ? 0.1 : 0);
    if (score < bestScore) {
      best = chords;
      bestScore = score;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Strumming

/**
 * One bar of eighth notes: D a downstroke, U an upstroke, - the hand keeps
 * moving without hitting the strings.
 */
export interface StrumPattern {
  name: string;
  slots: string;
  hint: string;
}

export const STRUM_PATTERNS = {
  quarters: { name: "Quarter-note downstrokes", slots: "D-D-D-D-", hint: "One downstroke on every beat" },
  eighths: { name: "Down-up eighths", slots: "DUDUDUDU", hint: "Down on the beat, up on the &" },
  folk: { name: "Down, down-up, up-down-up", slots: "D-DU-UDU", hint: "Miss the strings on the & of 1 and on 3, but keep the hand moving" },
  eighths_down: { name: "Eighth-note downstrokes", slots: "DDDDDDDD", hint: "Every eighth note a downstroke: small, fast motions from the wrist" },
  upstrokes: { name: "Upstrokes on the &", slots: "-U-U-U-U", hint: "Swing down without touching the strings, hit on the way up" },
} satisfies Record<string, StrumPattern>;

export type PatternId = keyof typeof STRUM_PATTERNS;

/** Picking-hand strokes for one chord: the bar pattern restarted at each change. */
export function chordStrokes(pattern: PatternId, beats: number): string {
  const bar = STRUM_PATTERNS[pattern].slots;
  return Array.from({ length: beats * 2 }, (_, i) => bar[i % bar.length]).join("");
}

export function strumsPerChord(pattern: PatternId, beats: number): number {
  return [...chordStrokes(pattern, beats)].filter((stroke) => stroke !== "-").length;
}

// ---------------------------------------------------------------------------
// Levels

export interface DrillLevel {
  tier: ChangeTier;
  pattern: PatternId;
  /** Beats on each chord before changing. */
  beats: number;
  /** Added to the session's starting tempo. */
  bpmAdd: number;
}

/** Easy changes first, then each tier again with fewer strums, harder picking and more speed. */
export const DEFAULT_LADDER: DrillLevel[] = [
  { tier: "easy", pattern: "quarters", beats: 8, bpmAdd: 0 },
  { tier: "easy", pattern: "quarters", beats: 4, bpmAdd: 0 },
  { tier: "easy", pattern: "eighths", beats: 4, bpmAdd: 0 },
  { tier: "easy", pattern: "folk", beats: 4, bpmAdd: 0 },
  { tier: "easy", pattern: "quarters", beats: 2, bpmAdd: 8 },
  { tier: "easy", pattern: "eighths", beats: 2, bpmAdd: 8 },
  { tier: "medium", pattern: "quarters", beats: 4, bpmAdd: 0 },
  { tier: "medium", pattern: "folk", beats: 4, bpmAdd: 0 },
  { tier: "medium", pattern: "eighths", beats: 2, bpmAdd: 4 },
  { tier: "medium", pattern: "upstrokes", beats: 4, bpmAdd: 4 },
  { tier: "medium", pattern: "eighths_down", beats: 2, bpmAdd: 8 },
  { tier: "hard", pattern: "quarters", beats: 4, bpmAdd: 0 },
  { tier: "hard", pattern: "folk", beats: 4, bpmAdd: 4 },
  { tier: "hard", pattern: "eighths", beats: 2, bpmAdd: 8 },
  { tier: "hard", pattern: "upstrokes", beats: 2, bpmAdd: 8 },
  { tier: "hard", pattern: "quarters", beats: 1, bpmAdd: 12 },
  { tier: "hard", pattern: "eighths", beats: 1, bpmAdd: 16 },
];

/** A skill's own ladder from its config, if it has a valid one, else the default. */
export function drillLadder(config: Record<string, unknown>): DrillLevel[] {
  const ladder = config.ladder as DrillLevel[] | undefined;
  const valid =
    Array.isArray(ladder) &&
    ladder.length > 0 &&
    ladder.every((l) => l.tier in TIER_LABELS && l.pattern in STRUM_PATTERNS && l.beats >= 1 && l.bpmAdd >= 0);
  return valid ? ladder : DEFAULT_LADDER;
}

/**
 * The ladder with every level's chord changes held at one tier, for players
 * who pick how hard the changes are themselves. Levels then only make the
 * strumming and the tempo harder: each strum step of the ladder once (at the
 * lowest tempo it appears with), from the most beats per chord to the fewest,
 * and the tempo never drops from one level to the next.
 */
export function fixedTierLadder(ladder: DrillLevel[], tier: ChangeTier): DrillLevel[] {
  const steps = new Map<string, { level: DrillLevel; first: number }>();
  ladder.forEach((level, i) => {
    const key = `${level.pattern}|${level.beats}`;
    const seen = steps.get(key);
    if (!seen) steps.set(key, { level: { ...level, tier }, first: i });
    else seen.level.bpmAdd = Math.min(seen.level.bpmAdd, level.bpmAdd);
  });
  let bpmAdd = 0;
  return [...steps.values()]
    .sort((a, b) => b.level.beats - a.level.beats || a.first - b.first)
    .map(({ level }) => ({ ...level, bpmAdd: (bpmAdd = Math.max(bpmAdd, level.bpmAdd)) }));
}

/** The ladder a session climbs: the skill's own, or with the changes held at the tier the player picked. */
export function sessionLadder(ladder: DrillLevel[], tier: ChangeTier | null): DrillLevel[] {
  return tier ? fixedTierLadder(ladder, tier) : ladder;
}

export function describeLevel(level: DrillLevel): string {
  const strums = strumsPerChord(level.pattern, level.beats);
  return `${TIER_LABELS[level.tier]} · ${STRUM_PATTERNS[level.pattern].name} · ${strums} strum${strums === 1 ? "" : "s"} per chord`;
}

/** What got harder going from one level to the next, for the screen between runs. */
export function levelChanges(from: DrillLevel, to: DrillLevel): string[] {
  const changes: string[] = [];
  if (to.tier !== from.tier) changes.push(`New chords: ${TIER_LABELS[to.tier].toLowerCase()}`);
  const before = strumsPerChord(from.pattern, from.beats);
  const after = strumsPerChord(to.pattern, to.beats);
  if (to.pattern !== from.pattern) changes.push(`New strum: ${STRUM_PATTERNS[to.pattern].name.toLowerCase()}`);
  if (after !== before) changes.push(`${after} strum${after === 1 ? "" : "s"} per chord (was ${before})`);
  if (to.bpmAdd !== from.bpmAdd) changes.push(`${to.bpmAdd > from.bpmAdd ? "+" : ""}${to.bpmAdd - from.bpmAdd} BPM`);
  return changes;
}

/** A clean run moves up a level; two missed runs in a row at a level move back down one. */
export function gradeRun(
  state: { level: number; missStreak: number },
  clean: boolean,
  levelCount: number,
): { level: number; missStreak: number } {
  if (clean) return { level: Math.min(state.level + 1, levelCount - 1), missStreak: 0 };
  if (state.missStreak + 1 >= 2) return { level: Math.max(0, state.level - 1), missStreak: 0 };
  return { level: state.level, missStreak: state.missStreak + 1 };
}

/** Beats in one run: at least `loops` times round the progression, and at least 16 beats. */
export function runBeats(level: DrillLevel, chords: number, loops: number): number {
  const loop = level.beats * chords;
  return loop * Math.max(loops, Math.ceil(16 / loop));
}

// ---------------------------------------------------------------------------
// Chord colors

/** One color per chord position, light enough for dark finger numbers on top. */
export const CHORD_COLORS = ["#E3A458", "#5CC8BE", "#F28DB2", "#8CB8F2", "#8FD17E", "#C3A6F0"];

export function chordColor(index: number): string {
  return CHORD_COLORS[index % CHORD_COLORS.length];
}

export const TIER_COLORS: Record<ChangeTier, string> = {
  easy: "#7CB679",
  medium: "#E3A458",
  hard: "#C9695B",
};

// ---------------------------------------------------------------------------
// Where the player left off

const LEVEL_KEY = "woodshed.chordChanges.level";
const TIER_KEY = "woodshed.chordChanges.tier";

/** A held tier has its own ladder, so its own place on it; the climbing ladder keeps the original key. */
function levelKey(profileId: string, skillId: string, tuning: string, tier: ChangeTier | null) {
  return tier ? `${profileId}|${skillId}|${tuning}|${tier}` : `${profileId}|${skillId}|${tuning}`;
}

function readStore(key: string): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}");
  } catch {
    return {};
  }
}

function writeStore(key: string, id: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...readStore(key), [id]: value }));
  } catch {
    // Storage can be unavailable; the next session then starts from the defaults.
  }
}

/** The level a profile reached last time in this tuning and tier, so the next session can start there. */
export function savedLevel(profileId: string, skillId: string, tuning: string, tier: ChangeTier | null): number | null {
  const saved = readStore(LEVEL_KEY)[levelKey(profileId, skillId, tuning, tier)];
  return typeof saved === "number" ? saved : null;
}

export function saveLevel(profileId: string, skillId: string, tuning: string, tier: ChangeTier | null, level: number) {
  writeStore(LEVEL_KEY, levelKey(profileId, skillId, tuning, tier), level);
}

/** The tier a profile held the changes at last time, or null if they climbed with the levels. */
export function savedTier(profileId: string, skillId: string): ChangeTier | null {
  const saved = readStore(TIER_KEY)[`${profileId}|${skillId}`];
  return typeof saved === "string" && saved in TIER_LABELS ? (saved as ChangeTier) : null;
}

export function saveTier(profileId: string, skillId: string, tier: ChangeTier | null) {
  writeStore(TIER_KEY, `${profileId}|${skillId}`, tier);
}
