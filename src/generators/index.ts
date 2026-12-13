import type { Generator } from "./types";
import { randomChordPicker } from "./randomChordPicker";
import { scalePatternPicker } from "./scalePatternPicker";
import { linePicker } from "./linePicker";
import { cuePicker } from "./cuePicker";
import { sweepPicker } from "./sweepPicker";

/**
 * The extensibility point for the whole app: a skill row names one of these
 * by `generator_type`. Reusing a generator for a new skill is a pure data
 * change (a new row in migrations/000X_*.sql). A new drill mechanic means
 * writing a generator here and registering it in this map.
 */
export const GENERATORS: Record<string, Generator> = {
  random_chord_picker: randomChordPicker,
  scale_pattern_picker: scalePatternPicker,
  line_picker: linePicker,
  cue_picker: cuePicker,
  sweep_picker: sweepPicker,
};

export type { Generator, Prompt, GeneratorInput } from "./types";
