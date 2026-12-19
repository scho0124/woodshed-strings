import { useEffect, useMemo, useRef, useState } from "react";
import { Shuffle } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Stepper } from "@/components/Stepper";
import { ChordDiagram } from "@/components/ChordDiagram";
import { cn } from "@/lib/utils";
import {
  STRUM_PATTERNS,
  TIER_HINTS,
  TIER_LABELS,
  TIER_COLORS,
  buildProgression,
  chordColor,
  describeLevel,
  type ChangeTier,
  type DrillLevel,
} from "@/lib/chordChanges";
import { CHORD_TUNINGS, chordTuning, soundingName } from "@/lib/tuningChords";

export interface ChordChangeChoice {
  tuning: string;
  selected: string[];
  chordsShown: number;
  /** Chord changes held at this tier, or null to get harder as the levels climb. */
  tier: ChangeTier | null;
  startLevel: number;
}

const TIER_CHOICES: (ChangeTier | null)[] = [null, "easy", "medium", "hard"];

/**
 * Session Setup for the Chord Changes drill: the tuning, which chords may
 * appear, how hard the changes between them are, how many make up the
 * progression, and the level to start on, with an example progression drawn
 * the way the drill will show it. `ladder` is the session's ladder, already
 * held at `value.tier` if one is picked.
 */
export function ChordChangeSetup({
  ladder,
  value,
  onChange,
  onTuningChange,
  onTierChange,
}: {
  ladder: DrillLevel[];
  value: ChordChangeChoice;
  onChange: (patch: Partial<ChordChangeChoice>) => void;
  /** Called instead of onChange when the tuning changes, so the caller can reset the rest. */
  onTuningChange: (tuning: string) => void;
  /** Called instead of onChange when the tier changes, so the caller can pick that ladder's starting level. */
  onTierChange: (tier: ChangeTier | null) => void;
}) {
  const tuning = chordTuning(value.tuning);
  const level = ladder[Math.min(value.startLevel, ladder.length - 1)];
  const [version, setVersion] = useState(0);

  const lastExample = useRef<string[] | undefined>(undefined);
  const example = useMemo(
    () => buildProgression(value.selected, tuning.shapes, value.chordsShown, level.tier, Math.random, lastExample.current),
    // `version` asks for another example. `value.tier` rebuilds it on every pick of the changes, even one
    // whose first level has the same tier as before (Climb with levels at level 1 to Small moves).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [value.selected, tuning, value.chordsShown, level.tier, value.tier, version],
  );
  useEffect(() => {
    lastExample.current = example;
  }, [example]);

  function toggle(chord: string) {
    onChange({
      selected: value.selected.includes(chord)
        ? value.selected.filter((c) => c !== chord)
        : [...value.selected, chord],
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <Label>Tuning</Label>
        <div className="flex flex-wrap gap-2">
          {CHORD_TUNINGS.map((t) => (
            <button
              key={t.name}
              type="button"
              onClick={() => t.name !== tuning.name && onTuningChange(t.name)}
              aria-pressed={t.name === tuning.name}
              className={cn(
                "rounded-full px-4 py-2 text-[13px] font-semibold",
                t.name === tuning.name ? "bg-rhythm text-bg" : "border border-border-strong text-ink-faint",
              )}
            >
              {t.name}
            </button>
          ))}
        </div>
        {tuning.transpose !== 0 && (
          <div className="text-xs text-ink-faint">
            Same shapes as standard, named as you finger them. Everything sounds{" "}
            {tuning.transpose === -1 ? "a half step" : "a whole step"} lower: a G shape sounds{" "}
            {soundingName("G", tuning.transpose)}.
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        <Label>Chords</Label>
        <div className="flex flex-wrap gap-2">
          {Object.keys(tuning.shapes).map((chord) => (
            <button
              key={chord}
              type="button"
              onClick={() => toggle(chord)}
              aria-pressed={value.selected.includes(chord)}
              className={cn(
                "rounded-full px-4 py-2 text-[13px] font-semibold",
                value.selected.includes(chord) ? "bg-rhythm text-bg" : "border border-border-strong text-ink-faint",
              )}
            >
              {chord}
            </button>
          ))}
        </div>
        {value.selected.length < 2 && <div className="text-xs text-danger">Pick at least two chords.</div>}
      </div>

      <div className="flex flex-col gap-2.5">
        <Label>Chord changes</Label>
        <div className="flex flex-wrap gap-2">
          {TIER_CHOICES.map((tier) => {
            const on = tier === value.tier;
            return (
              <button
                key={tier ?? "climb"}
                type="button"
                onClick={() => !on && onTierChange(tier)}
                aria-pressed={on}
                className={cn(
                  "flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold",
                  on ? "bg-rhythm text-bg" : "border border-border-strong text-ink-faint",
                )}
              >
                {tier && <span className="h-2 w-2 rounded-full" style={{ background: TIER_COLORS[tier] }} />}
                {tier ? TIER_LABELS[tier] : "Climb with levels"}
              </button>
            );
          })}
        </div>
        <div className="text-xs text-ink-faint">
          {value.tier
            ? `${TIER_HINTS[value.tier]}, at every level. Levels make the strumming and tempo harder.`
            : "Changes start small and move the hand further as you climb, along with the strumming and tempo."}
        </div>
      </div>

      <div className="flex flex-wrap gap-10">
        <Stepper
          label="Chords shown"
          value={value.chordsShown}
          onChange={(chordsShown) => onChange({ chordsShown })}
          min={2}
          max={6}
        />
        <div className="flex flex-col gap-2.5">
          <Stepper
            label="Starting level"
            value={value.startLevel + 1}
            onChange={(n) => onChange({ startLevel: n - 1 })}
            min={1}
            max={ladder.length}
          />
        </div>
      </div>

      <div className="flex max-w-2xl flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[13px] font-semibold text-ink">
              Level {value.startLevel + 1} of {ladder.length}
              {level.bpmAdd > 0 && <span className="font-normal text-ink-faint"> · +{level.bpmAdd} BPM</span>}
            </div>
            <div className="mt-1 text-xs text-ink-muted">{describeLevel(level)}</div>
            <div className="mt-1 text-xs text-ink-faint">
              {TIER_HINTS[level.tier]}. {STRUM_PATTERNS[level.pattern].hint}.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVersion((v) => v + 1)}
            className="flex shrink-0 items-center gap-1.5 text-[11px] text-ink-faint hover:text-ink"
            title="Show another example progression"
          >
            <Shuffle size={12} />
            Another
          </button>
        </div>
        {example.length >= 2 ? (
          <div className="flex flex-wrap items-end gap-3">
            {example.map((chord, i) => (
              <div key={`${chord}-${i}`} className="flex flex-col items-center gap-1">
                <div className="font-display text-lg font-semibold" style={{ color: chordColor(i) }}>
                  {chord}
                </div>
                <ChordDiagram name={chord} shape={tuning.shapes[chord]} color={chordColor(i)} size="sm" />
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-ink-faint">Pick at least two chords to see an example.</div>
        )}
        <div className="text-[11px] text-ink-faint">
          Example {TIER_LABELS[level.tier].toLowerCase()} progression. Clean runs move you up a level; two misses in a
          row move you back one.
        </div>
      </div>
    </div>
  );
}
