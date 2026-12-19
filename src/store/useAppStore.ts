import { create } from "zustand";
import type { ChangeTier } from "@/lib/chordChanges";
import type { GuitarPath, Profile, Roadmap, RoadmapStage, SkillWithProgress } from "@/lib/types";

export interface SessionConfig {
  sets: number;
  repsPerSet: number;
  tempo: number;
  restSeconds: number;
  selectedPoolItems: string[];
  autoProgress: boolean;
  /** Set for the Chord Changes drill (generator_type chord_change_drill). */
  chordChanges?: ChordChangeSettings;
}

export interface ChordChangeSettings {
  /** A name from CHORD_TUNINGS in src/lib/tuningChords.ts. */
  tuning: string;
  /** Chords in the looping progression, all shown at once. */
  chordsShown: number;
  /** Index into the session's ladder of levels (sessionLadder in src/lib/chordChanges.ts). */
  startLevel: number;
  /** Chord changes held at this tier for every level, or null to get harder as the levels climb. */
  tier: ChangeTier | null;
}

export type TabSortKey = "title" | "artist" | "tuning" | "created_at";

/** Tab library search/sort, kept here so it survives opening a tab and coming back. */
export interface TabFilters {
  query: string;
  tuning: string | null;
  sortKey: TabSortKey;
  sortDir: "asc" | "desc";
}

/** What the song roadmap form holds, kept so it survives practicing a suggested skill. */
export interface RoadmapDraft {
  song: string;
  path: GuitarPath;
  /** Self-reported experience label; "" when not given. */
  experience: string;
  notes: string;
}

export interface RoadmapPending {
  /** null until the backend reports its first step. */
  stage: RoadmapStage | null;
  startedAt: number;
  song: string;
}

export interface RoadmapResult {
  profileId: string;
  draft: RoadmapDraft;
  roadmap: Roadmap;
}

interface AppState {
  profile: Profile | null;
  activePath: GuitarPath | null;
  activeSkill: SkillWithProgress | null;
  sessionConfig: SessionConfig | null;
  activeSessionId: string | null;
  sessionStartedAt: string | null;
  tabFilters: TabFilters;
  /** Last tuning picked in the tuner. */
  tunerTuning: string | null;
  roadmapDraft: RoadmapDraft;
  roadmapResult: RoadmapResult | null;
  /** Set while a roadmap is being made. */
  roadmapPending: RoadmapPending | null;

  setProfile: (profile: Profile | null) => void;
  setActivePath: (path: GuitarPath | null) => void;
  setActiveSkill: (skill: SkillWithProgress | null) => void;
  setSessionConfig: (config: SessionConfig) => void;
  setActiveSessionId: (id: string | null) => void;
  setSessionStartedAt: (iso: string | null) => void;
  setTabFilters: (patch: Partial<TabFilters>) => void;
  setTunerTuning: (name: string) => void;
  setRoadmapDraft: (patch: Partial<RoadmapDraft>) => void;
  setRoadmapResult: (result: RoadmapResult | null) => void;
  setRoadmapPending: (pending: RoadmapPending | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  profile: null,
  activePath: null,
  activeSkill: null,
  sessionConfig: null,
  activeSessionId: null,
  sessionStartedAt: null,
  tabFilters: { query: "", tuning: null, sortKey: "title", sortDir: "asc" },
  tunerTuning: null,
  roadmapDraft: { song: "", path: "rhythm", experience: "", notes: "" },
  roadmapResult: null,
  roadmapPending: null,

  setProfile: (profile) => set({ profile }),
  setActivePath: (activePath) => set({ activePath }),
  setActiveSkill: (activeSkill) => set({ activeSkill }),
  setSessionConfig: (sessionConfig) => set({ sessionConfig }),
  setActiveSessionId: (activeSessionId) => set({ activeSessionId }),
  setSessionStartedAt: (sessionStartedAt) => set({ sessionStartedAt }),
  setTabFilters: (patch) => set((s) => ({ tabFilters: { ...s.tabFilters, ...patch } })),
  setTunerTuning: (tunerTuning) => set({ tunerTuning }),
  setRoadmapDraft: (patch) => set((s) => ({ roadmapDraft: { ...s.roadmapDraft, ...patch } })),
  setRoadmapResult: (roadmapResult) => set({ roadmapResult }),
  setRoadmapPending: (roadmapPending) => set({ roadmapPending }),
}));
