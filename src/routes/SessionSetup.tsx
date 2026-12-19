import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useHotkeys } from "@/hooks/useHotkeys";
import { TutorialCard } from "@/components/TutorialCard";
import { TabPreview } from "@/components/TabPreview";
import { Stepper } from "@/components/Stepper";
import { ChordChangeSetup, type ChordChangeChoice } from "@/components/ChordChangeSetup";
import {
  TIER_LABELS,
  drillLadder,
  runBeats,
  savedLevel,
  savedTier,
  saveTier,
  sessionLadder,
  type ChangeTier,
} from "@/lib/chordChanges";
import { chordTuning } from "@/lib/tuningChords";

/** Paths whose drills come with a tab: guitar and bass. */
const TAB_PATHS = ["rhythm", "lead", "bass"];

/** Drills that play on their own screen instead of the practice session's prompt cards. */
const DRILL_SCREENS: Record<string, string> = { chord_change_drill: "/session/changes" };

export function SessionSetup() {
  const navigate = useNavigate();
  const profile = useAppStore((s) => s.profile);
  const skill = useAppStore((s) => s.activeSkill);
  const setSessionConfig = useAppStore((s) => s.setSessionConfig);
  const setActiveSessionId = useAppStore((s) => s.setActiveSessionId);
  const setSessionStartedAt = useAppStore((s) => s.setSessionStartedAt);

  useEffect(() => {
    if (!profile) navigate("/profiles", { replace: true });
    else if (!skill) navigate("/home", { replace: true });
  }, [profile, skill, navigate]);

  const config = (skill?.config ?? {}) as Record<string, any>;
  const pool: string[] | undefined = config.pool;
  const poolLabel: string = config.pool_label ?? "Chord pool";
  const poolNoun: string = config.pool_label?.toLowerCase() ?? "chords";

  const [selected, setSelected] = useState<string[]>(config.default_selected ?? pool ?? []);
  const [sets, setSets] = useState<number>(config.default_sets ?? 4);
  const [repsPerSet, setRepsPerSet] = useState<number>(config.default_reps ?? 8);
  const [tempo, setTempo] = useState<number>(config.default_bpm ?? 80);
  const [restSeconds, setRestSeconds] = useState<number>(60);
  const [autoProgress, setAutoProgress] = useState(true);

  const isChordChanges = skill?.generator_type === "chord_change_drill";
  const skillLadder = useMemo(() => drillLadder(config), [config]);
  /** Where to start in a tuning and tier: the level reached there last time. */
  const startLevelFor = (tuningName: string, tier: ChangeTier | null) => {
    const saved = profile && skill ? savedLevel(profile.id, skill.id, tuningName, tier) : null;
    return Math.min(saved ?? 0, sessionLadder(skillLadder, tier).length - 1);
  };
  const choiceFor = (tuningName: string, chordsShown: number, tier: ChangeTier | null): ChordChangeChoice => {
    const tuning = chordTuning(tuningName);
    return {
      tuning: tuning.name,
      selected: tuning.defaults,
      chordsShown,
      tier,
      startLevel: startLevelFor(tuning.name, tier),
    };
  };
  const [changeChoice, setChangeChoice] = useState<ChordChangeChoice>(() =>
    choiceFor(
      config.default_tuning ?? "Standard",
      config.default_chords_shown ?? 4,
      profile && skill ? savedTier(profile.id, skill.id) : null,
    ),
  );
  const ladder = useMemo(() => sessionLadder(skillLadder, changeChoice.tier), [skillLadder, changeChoice.tier]);

  const minBpm = config.min_bpm ?? 40;
  const maxBpm = config.max_bpm ?? 180;

  function toggleChord(chord: string) {
    setSelected((prev) =>
      prev.includes(chord) ? prev.filter((c) => c !== chord) : [...prev, chord],
    );
  }

  const totalReps = sets * repsPerSet;
  const estSeconds = useMemo(() => {
    if (isChordChanges) {
      // Each rep is a run at the starting level, its count-in, and a few seconds to mark it.
      const level = ladder[changeChoice.startLevel];
      const beats = runBeats(level, changeChoice.chordsShown, config.loops ?? 2) + 4;
      return Math.round(totalReps * (beats * (60 / (tempo + level.bpmAdd)) + 4) + (sets - 1) * restSeconds);
    }
    const interval = 60 / tempo;
    return Math.round(totalReps * interval + (sets - 1) * restSeconds);
  }, [totalReps, tempo, sets, restSeconds, isChordChanges, ladder, changeChoice, config.loops]);
  const estMinutes = Math.max(1, Math.round(estSeconds / 60));

  const createSession = useMutation({
    mutationFn: () =>
      api.createSession({
        profile_id: profile!.id,
        skill_id: skill!.id,
        sets_planned: sets,
        reps_per_set_planned: repsPerSet,
        tempo_start: tempo,
        settings_snapshot: isChordChanges
          ? { restSeconds, ...changeChoice }
          : { selected, restSeconds, autoProgress },
      }),
    onSuccess: (session) => {
      if (isChordChanges) saveTier(profile!.id, skill!.id, changeChoice.tier);
      setSessionConfig({
        sets,
        repsPerSet,
        tempo,
        restSeconds,
        selectedPoolItems: isChordChanges ? changeChoice.selected : selected,
        autoProgress: isChordChanges ? false : autoProgress,
        chordChanges: isChordChanges
          ? {
              tuning: changeChoice.tuning,
              chordsShown: changeChoice.chordsShown,
              startLevel: changeChoice.startLevel,
              tier: changeChoice.tier,
            }
          : undefined,
      });
      setActiveSessionId(session.id);
      setSessionStartedAt(session.started_at);
      navigate(DRILL_SCREENS[skill!.generator_type] ?? "/session/practice");
    },
  });

  const canStart =
    !createSession.isPending &&
    !(pool && selected.length === 0) &&
    !(isChordChanges && changeChoice.selected.length < 2);

  useHotkeys({
    Enter: () => canStart && createSession.mutate(),
    Escape: () => navigate("/skills"),
  });

  if (!profile || !skill) return null;

  return (
    <div className="flex h-screen w-screen flex-col bg-bg">
      <div className="flex h-[72px] shrink-0 items-center gap-4 border-b border-border px-12">
        <button onClick={() => navigate("/skills")} className="text-lg text-ink-muted" aria-label="Back">
          &larr;
        </button>
        <div className="text-xs text-ink-faint">
          {skill.category} <span className="text-border-strong">/</span>{" "}
          <span className="text-rhythm">{skill.name}</span>
        </div>
      </div>

      <div className="flex flex-1 gap-9 overflow-auto px-12 py-8">
        <div className="flex flex-1 flex-col gap-6">
          <div>
            <div className="font-display text-[26px] font-semibold text-ink">{skill.name}</div>
            <div className="mt-2 max-w-xl text-[13px] leading-relaxed text-ink-muted">
              {skill.description}
            </div>
          </div>
          {config.tutorial_query && <TutorialCard skillId={skill.id} />}
          {isChordChanges && (
            <ChordChangeSetup
              ladder={ladder}
              value={changeChoice}
              onChange={(patch) => setChangeChoice((c) => ({ ...c, ...patch }))}
              onTuningChange={(name) => setChangeChoice((c) => choiceFor(name, c.chordsShown, c.tier))}
              onTierChange={(tier) =>
                setChangeChoice((c) => ({ ...c, tier, startLevel: startLevelFor(c.tuning, tier) }))
              }
            />
          )}
          {TAB_PATHS.includes(skill.path) && !isChordChanges && (
            <TabPreview skill={skill} items={selected.length ? selected : (pool ?? [])} />
          )}

          {pool && (
            <div className="flex flex-col gap-2.5">
              <Label>{poolLabel}</Label>
              <div className="flex flex-wrap gap-2">
                {pool.map((chord) => (
                  <button
                    key={chord}
                    onClick={() => toggleChord(chord)}
                    className={cn(
                      "rounded-full px-4 py-2 text-[13px] font-semibold",
                      selected.includes(chord)
                        ? "bg-rhythm text-bg"
                        : "border border-border-strong text-ink-faint",
                    )}
                  >
                    {chord}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-10">
            <Stepper label="Sets" value={sets} onChange={setSets} min={1} max={12} />
            <Stepper label="Reps per set" value={repsPerSet} onChange={setRepsPerSet} min={1} max={40} />
            <Stepper
              label="Rest between sets"
              value={restSeconds}
              onChange={setRestSeconds}
              min={0}
              max={180}
              suffix="s"
            />
          </div>

          <div className="flex flex-col gap-2.5">
            <Label htmlFor="tempo">
              {config.tempo_label ??
                (config.pattern ? "Groove tempo" : config.scale ? "Cue tempo" : "Chord change interval")}
              {" — "}
              {tempo} BPM
            </Label>
            <Slider
              id="tempo"
              value={[tempo]}
              min={minBpm}
              max={maxBpm}
              step={1}
              onValueChange={([v]) => setTempo(v)}
              className="max-w-[420px]"
            />
            <div className="flex max-w-[420px] justify-between text-[11px] text-ink-faint">
              <span>{minBpm}</span>
              <span>{maxBpm}</span>
            </div>
          </div>

          {isChordChanges ? (
            <div className="max-w-xl text-xs text-ink-faint">
              Each rep is one run through the progression to a click. Levels add tempo on top of this, so it
              rises as you climb.
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Switch checked={autoProgress} onCheckedChange={setAutoProgress} />
              <span className="text-[13px] text-ink">
                Increase tempo automatically after 2 clean sessions
              </span>
            </div>
          )}
        </div>

        <div className="h-fit w-[300px] shrink-0 rounded-[18px] border border-border bg-surface p-6">
          <div className="mb-4 text-xs font-semibold uppercase tracking-wide text-ink-faint">
            Session preview
          </div>
          <div className="flex flex-col gap-2.5 text-[13px]">
            <div className="flex justify-between">
              <span className="text-ink-muted">Sets</span>
              <span>{sets}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Total reps</span>
              <span>{totalReps}</span>
            </div>
            {pool && (
              <div className="flex justify-between">
                <span className="text-ink-muted">{poolLabel}</span>
                <span>
                  {selected.length} {poolNoun}
                </span>
              </div>
            )}
            {isChordChanges && (
              <>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Tuning</span>
                  <span>{changeChoice.tuning}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Chords</span>
                  <span>
                    {changeChoice.chordsShown} of {changeChoice.selected.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Chord changes</span>
                  <span>{changeChoice.tier ? TIER_LABELS[changeChoice.tier] : "Climb with levels"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Starting level</span>
                  <span>
                    {changeChoice.startLevel + 1} of {ladder.length}
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span className="text-ink-muted">Est. duration</span>
              <span>~{estMinutes} min</span>
            </div>
          </div>
          <Button
            className="mt-5 w-full"
            disabled={!canStart}
            onClick={() => createSession.mutate()}
          >
            Start Session &rarr;
          </Button>
          <button
            onClick={() => navigate("/skills")}
            className="mt-3 w-full text-center text-[13px] text-ink-faint"
          >
            Back to skills
          </button>
        </div>
      </div>
    </div>
  );
}
