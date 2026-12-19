import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Volume2, VolumeX } from "lucide-react";
import { api } from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";
import { ChordDiagram } from "@/components/ChordDiagram";
import { Button } from "@/components/ui/button";
import { useHotkeys } from "@/hooks/useHotkeys";
import { cn } from "@/lib/utils";
import { ClickTrack, type ClickKind } from "@/lib/clickTrack";
import {
  STRUM_PATTERNS,
  TIER_COLORS,
  TIER_HINTS,
  TIER_LABELS,
  buildProgression,
  changeTier,
  chordColor,
  chordStrokes,
  drillLadder,
  gradeRun,
  levelChanges,
  progressionCosts,
  runBeats,
  saveLevel,
  sessionLadder,
  strumsPerChord,
} from "@/lib/chordChanges";
import { chordTuning, soundingName } from "@/lib/tuningChords";

type Phase = "ready" | "playing" | "grading" | "resting" | "finishing";

const COUNT_IN_BEATS = 4;
/** Eighth-note slots the strum lane shows: this bar and the next. */
const LANE_SLOTS = 16;

const STROKE_ARROW: Record<string, string> = { D: "↓", U: "↑", "-": "·" };

/**
 * The Chord Changes drill: a looping, color-coded progression played to a
 * click, one graded run per rep. Clean runs climb the ladder of levels
 * (chordChanges.ts); two misses in a row step back down.
 */
export function ChordChanges() {
  const navigate = useNavigate();
  const profile = useAppStore((s) => s.profile);
  const skill = useAppStore((s) => s.activeSkill);
  const cfg = useAppStore((s) => s.sessionConfig);
  const sessionId = useAppStore((s) => s.activeSessionId);
  const settings = cfg?.chordChanges;

  const tuning = chordTuning(settings?.tuning);
  const heldTier = settings?.tier ?? null;
  const ladder = useMemo(() => sessionLadder(drillLadder(skill?.config ?? {}), heldTier), [skill, heldTier]);
  const loops = Number(skill?.config.loops ?? 2);
  const chordsShown = settings?.chordsShown ?? 4;
  const pool = cfg?.selectedPoolItems ?? [];

  const [grade, setGrade] = useState(() => ({
    level: Math.min(settings?.startLevel ?? 0, ladder.length - 1),
    missStreak: 0,
  }));
  const level = ladder[grade.level];
  const bpm = (cfg?.tempo ?? 80) + level.bpmAdd;

  const [chords, setChords] = useState<string[]>(() =>
    buildProgression(pool, tuning.shapes, chordsShown, level.tier),
  );
  const [phase, setPhase] = useState<Phase>("ready");
  const [slot, setSlot] = useState<number | null>(null);
  const [setIndex, setSetIndex] = useState(0);
  const [repIndex, setRepIndex] = useState(0);
  const [misses, setMisses] = useState(0);
  const [restRemaining, setRestRemaining] = useState(0);
  const [topCleanBpm, setTopCleanBpm] = useState<number | null>(null);
  const [lastChange, setLastChange] = useState<string[] | null>(null);
  const [muted, setMuted] = useState(false);
  const seqRef = useRef(0);

  const clickRef = useRef<ClickTrack | null>(null);
  if (!clickRef.current) clickRef.current = new ClickTrack();
  const click = clickRef.current;
  click.muted = muted;

  const strokes = chordStrokes(level.pattern, level.beats);
  const slotsPerChord = strokes.length;
  const totalSlots = runBeats(level, chords.length, loops) * 2;
  const costs = useMemo(() => progressionCosts(chords, tuning.shapes), [chords, tuning]);

  useEffect(() => {
    if (!profile || !skill || !cfg || !sessionId || !settings) navigate("/home", { replace: true });
    return () => click.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow the click track while a run plays.
  useEffect(() => {
    if (phase !== "playing") return;
    let frame = 0;
    const follow = () => {
      const pos = click.position();
      if (pos !== null) {
        if (pos >= totalSlots) {
          click.stop();
          setSlot(null);
          setPhase("grading");
          return;
        }
        setSlot(Math.max(Math.floor(pos), -COUNT_IN_BEATS * 2));
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [phase, totalSlots, click]);

  useEffect(() => {
    if (phase !== "resting") return;
    if (restRemaining <= 0) {
      setPhase("ready");
      return;
    }
    const t = setTimeout(() => setRestRemaining((r) => r - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, restRemaining]);

  const complete = useMutation({
    mutationFn: (args: { misses: number; tempoEnd: number }) =>
      api.completeSession({
        session_id: sessionId!,
        sets_completed: cfg!.sets,
        reps_completed: cfg!.sets * cfg!.repsPerSet,
        misses: args.misses,
        tempo_end: args.tempoEnd,
      }),
    onSuccess: () => navigate("/session/complete"),
  });

  function start() {
    if (chords.length < 2) return;
    setLastChange(null);
    setSlot(-COUNT_IN_BEATS * 2);
    setPhase("playing");
    void click.play({
      bpm,
      countInBeats: COUNT_IN_BEATS,
      totalSlots,
      clickFor: (s): ClickKind => {
        if (s % 2 !== 0) return null;
        if (s < 0) return "count";
        return s % slotsPerChord === 0 ? "change" : "beat";
      },
    });
  }

  function stop() {
    click.stop();
    setSlot(null);
    setPhase("ready");
  }

  function newProgression() {
    setChords(buildProgression(pool, tuning.shapes, chordsShown, level.tier, Math.random, chords));
  }

  function logEvent(eventType: string, payload: Record<string, unknown>) {
    seqRef.current += 1;
    void api.logSessionEvent({ session_id: sessionId!, seq: seqRef.current, event_type: eventType, payload });
  }

  function mark(clean: boolean) {
    click.stop();
    setSlot(null);
    const missTotal = clean ? misses : misses + 1;
    if (!clean) setMisses(missTotal);
    const topBpm = clean ? Math.max(topCleanBpm ?? 0, bpm) : topCleanBpm;
    if (clean) setTopCleanBpm(topBpm);
    logEvent(clean ? "rep_hit" : "rep_miss", {
      label: chords.join(" "),
      set: setIndex + 1,
      rep: repIndex + 1,
      level: grade.level + 1,
      bpm,
      tuning: tuning.name,
    });

    const next = gradeRun(grade, clean, ladder.length);
    const nextLevel = ladder[next.level];
    setGrade(next);
    setLastChange(
      next.level > grade.level
        ? [`Level ${next.level + 1}`, ...levelChanges(level, nextLevel)]
        : next.level < grade.level
          ? [`Back to level ${next.level + 1}`, "Two misses in a row: one step easier"]
          : clean
            ? null
            : ["Same level", "Miss the next one too and it steps back one"],
    );
    if (nextLevel.tier !== level.tier) {
      setChords(buildProgression(pool, tuning.shapes, chordsShown, nextLevel.tier, Math.random, chords));
    }
    if (profile && skill) saveLevel(profile.id, skill.id, tuning.name, heldTier, next.level);

    if (repIndex + 1 < cfg!.repsPerSet) {
      setRepIndex((r) => r + 1);
      setPhase("ready");
      return;
    }
    logEvent("set_complete", { set: setIndex + 1 });
    if (setIndex + 1 >= cfg!.sets) {
      setPhase("finishing");
      complete.mutate({ misses: missTotal, tempoEnd: topBpm ?? cfg!.tempo });
      return;
    }
    setSetIndex((s) => s + 1);
    setRepIndex(0);
    if (cfg!.restSeconds > 0) {
      setRestRemaining(cfg!.restSeconds);
      setPhase("resting");
    } else {
      setPhase("ready");
    }
  }

  const ready = !!(profile && skill && cfg && sessionId && settings);

  useHotkeys(
    phase === "ready"
      ? { " ": start, Enter: start, n: newProgression, c: () => setMuted((m) => !m), Escape: () => navigate("/skills") }
      : phase === "playing"
        ? { " ": stop, m: () => mark(false), c: () => setMuted((m) => !m), Escape: () => navigate("/skills") }
        : phase === "grading"
          ? { Enter: () => mark(true), m: () => mark(false), " ": start, Escape: () => navigate("/skills") }
          : phase === "resting"
            ? { Enter: () => setRestRemaining(0), Escape: () => navigate("/skills") }
            : {},
    ready,
  );

  if (!ready) return null;

  if (phase === "resting") {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-6 bg-bg">
        <div className="text-xs uppercase tracking-[2px] text-ink-faint">Rest</div>
        <div className="font-display text-7xl font-semibold text-ink">{restRemaining}s</div>
        <div className="text-sm text-ink-faint">
          Set {setIndex + 1} of {cfg.sets} next
        </div>
        <Button variant="outline" onClick={() => setRestRemaining(0)}>
          Skip rest
        </Button>
        <div className="text-xs text-ink-faint">Enter to skip &middot; Esc to exit</div>
      </div>
    );
  }

  if (phase === "finishing") {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-bg">
        <div className="text-sm text-ink-faint">Saving session...</div>
      </div>
    );
  }

  const playing = phase === "playing" && slot !== null;
  const counting = playing && slot! < 0;
  const current = playing && !counting ? Math.floor(slot! / slotsPerChord) % chords.length : null;
  const upNext = current === null ? 0 : (current + 1) % chords.length;
  const totalRepsDone = setIndex * cfg.repsPerSet + repIndex;
  const overallPct = Math.round((totalRepsDone / (cfg.sets * cfg.repsPerSet)) * 100);
  const diagramSize = chords.length <= 4 ? "lg" : "sm";
  const strums = strumsPerChord(level.pattern, level.beats);

  // The strum lane: this bar and the next, colored by the chord each slot belongs to.
  const laneStart = playing && !counting ? Math.floor(slot! / 8) * 8 : 0;
  const lane = Array.from({ length: LANE_SLOTS }, (_, i) => {
    const s = laneStart + i;
    const chordIndex = Math.floor(s / slotsPerChord) % chords.length;
    return {
      slot: s,
      chordIndex,
      stroke: strokes[s % slotsPerChord],
      changeHere: s % slotsPerChord === 0,
      count: s % 2 === 0 ? String(((s % 8) >> 1) + 1) : "&",
      inRun: s < totalSlots,
    };
  });

  return (
    <div className="flex h-screen w-screen flex-col bg-bg">
      <div className="flex h-16 shrink-0 items-center px-10">
        <button onClick={() => navigate("/skills")} className="w-40 text-left text-[13px] text-ink-faint">
          &times; Exit
        </button>
        <div className="flex-1 text-center text-[13px] text-ink-faint">
          {skill.name} &middot; {tuning.name}
        </div>
        <div className="flex w-40 items-center justify-end gap-3 text-[13px] text-ink-muted">
          <button
            onClick={() => setMuted((m) => !m)}
            className="text-ink-faint hover:text-ink"
            title={muted ? "Turn the click on (C)" : "Turn the click off (C)"}
            aria-label={muted ? "Turn the click on" : "Turn the click off"}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          {bpm} BPM &#9834;
        </div>
      </div>
      <div className="h-1 shrink-0 bg-border">
        <div className="h-full bg-rhythm transition-all" style={{ width: `${overallPct}%` }} />
      </div>

      <div className="mt-3.5 flex flex-col items-center gap-2">
        <div className="text-xs text-ink-faint">
          Set {setIndex + 1} of {cfg.sets} &middot; Rep {repIndex + 1} of {cfg.repsPerSet}
        </div>
        <div className="flex items-center gap-1" aria-label={`Level ${grade.level + 1} of ${ladder.length}`}>
          {ladder.map((l, i) => (
            <div
              key={i}
              title={`Level ${i + 1}: ${TIER_LABELS[l.tier]}`}
              className={cn("h-1.5 rounded-full", i === grade.level ? "w-6" : "w-3", i > grade.level && "opacity-30")}
              style={{ background: TIER_COLORS[l.tier] }}
            />
          ))}
        </div>
        <div className="text-[13px] text-ink">
          <span className="font-semibold">Level {grade.level + 1}</span>
          <span className="text-ink-faint"> of {ladder.length} &middot; </span>
          <span style={{ color: TIER_COLORS[level.tier] }}>{TIER_LABELS[level.tier]}</span>
          <span className="text-ink-faint">
            {" "}
            &middot; {STRUM_PATTERNS[level.pattern].name} &middot; {strums} strum{strums === 1 ? "" : "s"} per chord
          </span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        <div className="m-auto flex flex-col items-center gap-8 py-4">
          <div className="flex max-w-[calc(100vw-5rem)] flex-wrap items-center justify-center gap-y-4">
            {chords.map((chord, i) => {
              const tier = costs.length ? changeTier(costs[i]) : null;
              const isCurrent = i === current;
              const isNext = playing && i === upNext && !isCurrent;
              const color = chordColor(i);
              return (
                <Fragment key={`${chord}-${i}`}>
                  <div
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-2xl border-2 px-4 pb-3 pt-2 transition-all",
                      isCurrent ? "scale-105 bg-surface" : "border-transparent",
                      playing && !isCurrent && !isNext && "opacity-45",
                    )}
                    style={isCurrent ? { borderColor: color } : undefined}
                  >
                    <div className="flex h-4 items-center text-[10px] font-semibold uppercase tracking-wide text-ink-faint">
                      {isCurrent ? "Now" : isNext ? "Next" : ""}
                    </div>
                    <div className="font-display text-4xl font-bold leading-none" style={{ color }}>
                      {chord}
                    </div>
                    {tuning.transpose !== 0 && (
                      <div className="text-[11px] text-ink-faint">sounds {soundingName(chord, tuning.transpose)}</div>
                    )}
                    <ChordDiagram name={chord} shape={tuning.shapes[chord]} color={color} size={diagramSize} />
                  </div>
                  {tier && (
                    <div
                      className="flex flex-col items-center gap-1 px-2"
                      title={`${TIER_LABELS[tier]}: ${TIER_HINTS[tier]}`}
                    >
                      <span className="text-lg text-ink-faint">{i === chords.length - 1 ? "↺" : "→"}</span>
                      <span className="h-2 w-2 rounded-full" style={{ background: TIER_COLORS[tier] }} />
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-2">
            <div className="flex gap-1">
              {lane.map((cell, i) => {
                const color = chordColor(cell.chordIndex);
                const now = playing && cell.slot === slot;
                const done = playing && !counting && cell.slot < slot!;
                return (
                  <div key={i} className={cn("flex w-10 flex-col items-center gap-1", i === 8 && "ml-3")}>
                    <div className="h-4 text-[11px] font-semibold" style={{ color }}>
                      {cell.changeHere && cell.inRun ? chords[cell.chordIndex] : ""}
                    </div>
                    <div
                      className={cn(
                        "flex h-12 w-10 items-center justify-center rounded-lg text-2xl font-bold transition-colors",
                        !cell.inRun && "opacity-20",
                        done && "opacity-35",
                      )}
                      style={{
                        background: now ? color : `${color}22`,
                        color: now ? "#14120F" : cell.stroke === "-" ? `${color}66` : color,
                        boxShadow: cell.changeHere ? `inset 3px 0 0 ${color}` : undefined,
                      }}
                    >
                      {STROKE_ARROW[cell.stroke]}
                    </div>
                    <div className={cn("text-[11px]", cell.count === "&" ? "text-ink-faint" : "text-ink-muted")}>
                      {cell.count}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="text-[11px] text-ink-faint">
              &darr; down &middot; &uarr; up &middot; &middot; keep the hand moving, miss the strings &middot;{" "}
              {STRUM_PATTERNS[level.pattern].hint}
            </div>
          </div>

          <div className="flex min-h-24 flex-col items-center justify-center gap-2 text-center">
            {phase === "ready" && (
              <>
                {lastChange && (
                  <div className="text-sm">
                    <span className="font-semibold text-ink">{lastChange[0]}</span>
                    {lastChange.length > 1 && <span className="text-ink-muted"> &middot; {lastChange.slice(1).join(" · ")}</span>}
                  </div>
                )}
                <div className="text-sm text-ink-faint">
                  {chords.length < 2
                    ? "This tuning needs at least two of your chords to make a progression."
                    : `${COUNT_IN_BEATS}-beat count-in, then ${totalSlots / 2} beats at ${bpm} BPM. Change on the colored edge.`}
                </div>
              </>
            )}
            {counting && (
              <div className="font-display text-6xl font-bold text-ink">{Math.ceil(-slot! / 2)}</div>
            )}
            {playing && !counting && (
              <div className="text-sm text-ink-faint">
                Beat {Math.floor(slot! / 2) + 1} of {totalSlots / 2}
              </div>
            )}
            {phase === "grading" && (
              <>
                <div className="font-display text-2xl font-semibold text-ink">How was that run?</div>
                <div className="text-sm text-ink-faint">
                  Clean means every change landed on time with the chord ringing. Be honest; it picks your next level.
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3.5 pb-11">
        {phase === "ready" && (
          <>
            <div className="flex gap-4">
              <Button variant="outline" size="lg" onClick={newProgression}>
                New progression
              </Button>
              <Button size="lg" onClick={start} disabled={chords.length < 2}>
                Start run &rarr;
              </Button>
            </div>
            <div className="text-xs text-ink-faint">Space start &middot; N new progression &middot; C click &middot; Esc exit</div>
          </>
        )}
        {phase === "playing" && (
          <>
            <div className="flex gap-4">
              <Button variant="outline" size="lg" onClick={stop}>
                Stop
              </Button>
              <Button variant="danger" size="lg" onClick={() => mark(false)}>
                Missed it
              </Button>
            </div>
            <div className="text-xs text-ink-faint">Space stop &middot; M missed &middot; C click &middot; Esc exit</div>
          </>
        )}
        {phase === "grading" && (
          <>
            <div className="flex gap-4">
              <Button variant="danger" size="lg" onClick={() => mark(false)}>
                Missed some
              </Button>
              <Button size="lg" onClick={() => mark(true)}>
                Clean &mdash; Next &rarr;
              </Button>
            </div>
            <div className="text-xs text-ink-faint">Enter clean &middot; M missed &middot; Space run it again &middot; Esc exit</div>
          </>
        )}
      </div>
    </div>
  );
}
