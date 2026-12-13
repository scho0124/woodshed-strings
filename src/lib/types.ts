export type GuitarPath =
  | "rhythm"
  | "lead"
  | "bass"
  | "ukulele";

export interface Profile {
  id: string;
  name: string;
  color: string;
  created_at: string;
  /** When this profile allowed audio input; null means not allowed. */
  audio_consent_at: string | null;
}

export interface SkillWithProgress {
  id: string;
  path: GuitarPath;
  category: string;
  name: string;
  description: string;
  generator_type: string;
  config: Record<string, unknown>;
  mastery_reps: number;
  sort_order: number;
  total_reps: number;
  last_practiced_at: string | null;
  best_tempo: number | null;
}

export interface Session {
  id: string;
  profile_id: string;
  skill_id: string;
  started_at: string;
  ended_at: string | null;
  sets_planned: number;
  reps_per_set_planned: number;
  sets_completed: number;
  reps_completed: number;
  misses: number;
  tempo_start: number | null;
  tempo_end: number | null;
  settings_snapshot: Record<string, unknown>;
}

export interface SessionSummary {
  id: string;
  skill_id: string;
  skill_name: string;
  path: GuitarPath;
  started_at: string;
  ended_at: string | null;
  sets_completed: number;
  reps_completed: number;
  tempo_start: number | null;
  tempo_end: number | null;
  difficulty: string | null;
}

export interface WeekCount {
  week_start: string;
  session_count: number;
}

export interface ProgressStats {
  total_sessions: number;
  current_streak_days: number;
  total_practice_seconds: number;
  skills_mastered: number;
  weekly_session_counts: WeekCount[];
}

export type Difficulty = "too_easy" | "easy" | "just_right" | "hard" | "too_hard";

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  too_easy: "Too Easy",
  easy: "Easy",
  just_right: "Just Right",
  hard: "Hard",
  too_hard: "Too Hard",
};

export const PATH_LABELS: Record<GuitarPath, string> = {
  rhythm: "Rhythm Guitar",
  lead: "Lead Guitar",
  bass: "Bass Guitar",
  ukulele: "Ukulele",
};

export const PATH_ACCENT: Record<GuitarPath, { text: string; bg: string; tint: string }> = {
  rhythm: { text: "text-rhythm", bg: "bg-rhythm", tint: "bg-rhythm-tint" },
  lead: { text: "text-lead", bg: "bg-lead", tint: "bg-lead-tint" },
  bass: { text: "text-bass", bg: "bg-bass", tint: "bg-bass-tint" },
  ukulele: { text: "text-ukulele", bg: "bg-ukulele", tint: "bg-ukulele-tint" },
};

/** A tutorial pick; see src-tauri/src/tutorials.rs for how it's ranked. */
export interface TutorialVideo {
  video_id: string;
  title: string;
  channel: string;
  thumbnail_url: string;
  duration_seconds: number;
  views: number;
  /** null when the uploader hides likes. */
  likes: number | null;
  comments_sampled: number;
  positive_comments: number;
  negative_comments: number;
  score: number;
  /** False when the uploader blocks playback outside YouTube; it opens in the browser instead. */
  embeddable: boolean;
}

export interface SkillTutorial {
  query: string;
  /** A plain YouTube search for the same query, for when there's no pick. */
  search_url: string;
  /** Best first. */
  videos: TutorialVideo[];
  fetched_at: string | null;
  /** True when YOUTUBE_API_KEY isn't set in src-tauri/.env. */
  missing_api_key: boolean;
}

export interface TabSummary {
  id: string;
  title: string;
  artist: string;
  tuning: string;
  capo: number;
  file_name: string;
  mime_type: string;
  created_at: string;
}

export interface TabDetail extends TabSummary {
  /** The tab text for text files; null for files that open in another app. */
  content: string | null;
}

/** Events streamed from the Rust audio analysis (see src-tauri/src/audio/analysis.rs). */
export type AudioEvent =
  | { type: "frame"; t: number; hz: number | null; clarity: number; level_db: number; clipping: boolean }
  | { type: "onset"; t: number }
  | { type: "note"; t: number; hz: number; legato: boolean }
  | { type: "error"; message: string };

export interface AudioInputInfo {
  id: string;
  name: string;
  channels: number;
  sample_rate: number;
  is_default: boolean;
  likely_instrument: boolean;
  /** Connected over USB, going by its name or id. */
  likely_usb: boolean;
}

export interface AudioSettings {
  device_id: string | null;
  /** Input channel to listen to; null mixes all channels. */
  channel: number | null;
  gate_db: number;
  a4_hz: number;
}

export interface StartedInput {
  session: number;
  device_name: string;
  sample_rate: number;
  channels: number;
}

export interface PlayAlongRunSummary {
  id: string;
  tab_id: string;
  started_at: string;
  ended_at: string;
  completed: boolean;
  notes_played: number;
  first_try_hits: number;
  retried_hits: number;
  skipped: number;
  wrong_notes: number;
}

/** Where song roadmaps are made; see src-tauri/src/roadmap.rs. */
export type RoadmapProvider = "local" | "cloud";

export interface RoadmapSettings {
  provider: RoadmapProvider;
  /** OpenAI-compatible API base, e.g. http://localhost:11434/v1 for Ollama. */
  local_url: string;
  local_model: string;
}

export interface RoadmapStatus {
  settings: RoadmapSettings;
  /** TAVILY_API_KEY is set, so the model gets web research about the song. */
  has_search_key: boolean;
  /** WOODSHED_CLOUD_URL is set. False until the cloud server exists. */
  cloud_available: boolean;
}

export type RoadmapVerdict = "ready" | "almost" | "not_yet";

export interface SteppingStone {
  title: string;
  artist: string;
  why: string;
  builds: string[];
}

export interface RoadmapSkillPick {
  skill_id: string;
  name: string;
  why: string;
}

export interface RoadmapPlan {
  verdict: RoadmapVerdict;
  summary: string;
  song: {
    title: string;
    artist: string;
    /** beginner, intermediate, advanced or expert; empty when unknown. */
    difficulty: string;
    techniques: string[];
  };
  gaps: string[];
  /** Easiest first. */
  stepping_stones: SteppingStone[];
  practice_skills: RoadmapSkillPick[];
  tips: string[];
}

export interface Roadmap {
  plan: RoadmapPlan;
  sources: { title: string; url: string }[];
  generated_by: string;
  /** False when the model worked from memory, without web research. */
  researched: boolean;
  /** Why the web search failed, when it did. */
  research_error: string | null;
  generated_at: string;
}

export type RoadmapStage = { stage: "researching" } | { stage: "asking"; by: string };
