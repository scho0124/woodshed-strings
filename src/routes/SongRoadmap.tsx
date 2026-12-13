import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Channel } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ExternalLink, LoaderCircle, RefreshCw, Route } from "lucide-react";
import { api } from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";
import type { RoadmapDraft } from "@/store/useAppStore";
import { selectClass } from "@/components/AudioGate";
import { PathIcon } from "@/components/PathIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHotkeys } from "@/hooks/useHotkeys";
import { EXPERIENCE_OPTIONS, VERDICT_COPY, hasModel, lessonSearchUrl, songLabel, tabSongOptions } from "@/lib/roadmap";
import { PATH_ACCENT, PATH_LABELS } from "@/lib/types";
import type { GuitarPath, Roadmap, RoadmapSettings, RoadmapStage, RoadmapStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const PATHS = Object.keys(PATH_LABELS) as GuitarPath[];

function stageText(stage: RoadmapStage | null, song: string) {
  if (!stage) return "Looking at your practice record...";
  if (stage.stage === "researching") return `Searching the web for "${song}"...`;
  return `Asking ${stage.by}...`;
}

function useElapsedSeconds(since: number | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (since == null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [since]);
  return since == null ? 0 : Math.max(0, Math.floor((now - since) / 1000));
}

function SectionTitle({ children }: { children: string }) {
  return <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{children}</div>;
}

function Chips({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span key={item} className="rounded-full border border-border-strong px-2.5 py-0.5 text-[12px] text-ink-muted">
          {item}
        </span>
      ))}
    </div>
  );
}

/** One-line readiness of the local model, so nobody waits a minute to learn Ollama isn't running. */
function LocalModelStatus({ settings, onOpenSettings }: { settings: RoadmapSettings; onOpenSettings: () => void }) {
  const models = useQuery({
    queryKey: ["local-models", settings.local_url],
    queryFn: () => api.listLocalModels(settings.local_url),
    retry: false,
    staleTime: 30_000,
  });

  let dot = "bg-ink-faint";
  let text = `Checking for ${settings.local_model}...`;
  if (models.error) {
    dot = "bg-danger";
    text = String(models.error);
  } else if (models.data && !hasModel(models.data, settings.local_model)) {
    dot = "bg-rhythm";
    text = `${settings.local_model} isn't on the model server. Download it with "ollama pull ${settings.local_model}", or pick another model in settings.`;
  } else if (models.data) {
    dot = "bg-success";
    text = `${settings.local_model} is ready on this computer.`;
  }

  return (
    <div className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-faint">
      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", dot)} />
      <span className="flex-1">{text}</span>
      {(models.error || (models.data && !hasModel(models.data, settings.local_model))) && (
        <button onClick={onOpenSettings} className="shrink-0 text-rhythm hover:underline">
          Settings
        </button>
      )}
    </div>
  );
}

/** Saves a settings field on Enter without also triggering the screen's Enter shortcut. */
function blurOnEnter(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  e.currentTarget.blur();
}

function SettingsPanel({ status }: { status: RoadmapStatus }) {
  const queryClient = useQueryClient();
  const { settings } = status;
  const [url, setUrl] = useState(settings.local_url);
  const [customModel, setCustomModel] = useState(settings.local_model);
  useEffect(() => {
    setUrl(settings.local_url);
    setCustomModel(settings.local_model);
  }, [settings.local_url, settings.local_model]);

  const save = useMutation({
    mutationFn: (patch: Partial<RoadmapSettings>) => api.setRoadmapSettings({ ...settings, ...patch }),
    onSuccess: (saved) => queryClient.setQueryData(["roadmap-settings"], saved),
  });

  const models = useQuery({
    queryKey: ["local-models", settings.local_url],
    queryFn: () => api.listLocalModels(settings.local_url),
    retry: false,
    staleTime: 30_000,
    enabled: settings.provider === "local",
  });
  const modelOptions = models.data ?? [];
  const listed = hasModel(modelOptions, settings.local_model);

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-col gap-2">
        <Label>Where roadmaps are made</Label>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => save.mutate({ provider: "local" })}
            aria-pressed={settings.provider === "local"}
            className={cn(
              "rounded-[10px] border px-3.5 py-2.5 text-left text-[13px]",
              settings.provider === "local" ? "border-rhythm bg-rhythm-tint text-ink" : "border-border-strong text-ink-muted hover:bg-surface-hover",
            )}
          >
            <div className="font-semibold">Local model</div>
            <div className="text-[12px] text-ink-faint">Runs on this computer. Your practice record stays here.</div>
          </button>
          <button
            onClick={() => save.mutate({ provider: "cloud" })}
            disabled={!status.cloud_available}
            aria-pressed={settings.provider === "cloud"}
            className={cn(
              "rounded-[10px] border px-3.5 py-2.5 text-left text-[13px] disabled:cursor-not-allowed disabled:opacity-50",
              settings.provider === "cloud" ? "border-rhythm bg-rhythm-tint text-ink" : "border-border-strong text-ink-muted hover:bg-surface-hover",
            )}
          >
            <div className="font-semibold">Woodshed Cloud</div>
            <div className="text-[12px] text-ink-faint">
              {status.cloud_available ? "No model to install. Sends your practice record to the server." : "Coming later."}
            </div>
          </button>
        </div>
      </div>

      {settings.provider === "local" && (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="roadmap-url">Model server</Label>
            <Input
              id="roadmap-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onBlur={() => url.trim() !== settings.local_url && save.mutate({ local_url: url })}
              onKeyDown={blurOnEnter}
              placeholder="http://localhost:11434/v1"
            />
            <div className="text-[12px] leading-relaxed text-ink-faint">
              Any server with an OpenAI-compatible API: Ollama (http://localhost:11434/v1), LM Studio
              (http://localhost:1234/v1) or llama.cpp's llama-server (http://localhost:8080/v1).
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="roadmap-model">Model</Label>
              <button
                onClick={() => models.refetch()}
                className="flex items-center gap-1.5 text-[11px] text-ink-faint hover:text-ink"
                title="Ask the server for its models again"
              >
                <RefreshCw size={12} className={cn(models.isFetching && "animate-spin")} />
                Refresh
              </button>
            </div>
            {modelOptions.length > 0 ? (
              <select
                id="roadmap-model"
                className={selectClass}
                value={listed ? modelOptions.find((m) => hasModel([m], settings.local_model)) : settings.local_model}
                onChange={(e) => save.mutate({ local_model: e.target.value })}
              >
                {!listed && <option value={settings.local_model}>{settings.local_model} (not downloaded)</option>}
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id="roadmap-model"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                onBlur={() => customModel.trim() !== settings.local_model && save.mutate({ local_model: customModel })}
                onKeyDown={blurOnEnter}
                placeholder="qwen3:8b"
              />
            )}
            <div className="text-[12px] leading-relaxed text-ink-faint">
              {models.error ? `${String(models.error)} ` : ""}
              To set up: install Ollama from ollama.com, then run "ollama pull qwen3:8b". It needs about 6 GB of free
              memory. "qwen3:4b" needs about 3 GB but is more likely to suggest songs that don't exist.
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Web research</Label>
            <div className="text-[12px] leading-relaxed text-ink-faint">
              {status.has_search_key
                ? "On. Tavily searches the web for the song before the model answers. Only the song name and instrument are sent."
                : "Off. Add TAVILY_API_KEY to src-tauri/.env and restart to have Tavily look the song up first. Without it the model works from memory, which is less reliable for less famous songs."}
            </div>
          </div>
        </>
      )}

      {save.error && <div className="text-[12px] text-danger">Couldn't save: {String(save.error)}</div>}
    </div>
  );
}

function RoadmapView({ roadmap, path, onPractice }: { roadmap: Roadmap; path: GuitarPath; onPractice: (skillId: string) => void }) {
  const { plan } = roadmap;
  const verdict = VERDICT_COPY[plan.verdict];
  const ready = plan.verdict === "ready";

  return (
    <div className="flex flex-col gap-5">
      <div className={cn("flex flex-col gap-3 rounded-2xl border bg-surface p-5", verdict.border)}>
        <div className={cn("font-display text-[22px] font-semibold", verdict.text)}>{verdict.title}</div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[15px] font-semibold text-ink">{songLabel(plan.song.title, plan.song.artist)}</span>
          <span className="text-[12px] text-ink-faint">
            {PATH_LABELS[path]}
            {plan.song.difficulty && ` · ${plan.song.difficulty}`}
          </span>
        </div>
        {plan.summary && <div className="text-[14px] leading-relaxed text-ink-muted">{plan.summary}</div>}
        {plan.song.techniques.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <SectionTitle>What the song needs</SectionTitle>
            <Chips items={plan.song.techniques} />
          </div>
        )}
        {plan.gaps.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <SectionTitle>Not in your practice yet</SectionTitle>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px] text-ink-muted">
              {plan.gaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {plan.stepping_stones.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <SectionTitle>{ready ? "Optional warm-ups" : "Songs to learn first, easiest first"}</SectionTitle>
          <ol className="flex flex-col overflow-hidden rounded-2xl border border-border">
            {plan.stepping_stones.map((s, i) => (
              <li key={s.title} className="flex gap-4 border-b border-border/60 bg-surface px-5 py-4 last:border-b-0">
                <div className="font-display text-lg font-semibold text-ink-faint">{i + 1}</div>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="text-[14px] font-semibold text-ink">{songLabel(s.title, s.artist)}</div>
                  {s.why && <div className="text-[13px] leading-relaxed text-ink-muted">{s.why}</div>}
                  {s.builds.length > 0 && <Chips items={s.builds} />}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 self-start"
                  onClick={() => openUrl(lessonSearchUrl(s, path))}
                  title="Search YouTube for a lesson on this song"
                >
                  Find a lesson <ExternalLink size={13} />
                </Button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {plan.practice_skills.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <SectionTitle>Practice in Woodshed</SectionTitle>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
            {plan.practice_skills.map((p) => (
              <button
                key={p.skill_id}
                onClick={() => onPractice(p.skill_id)}
                className="flex flex-col gap-1 rounded-[14px] border border-border bg-surface p-4 text-left hover:bg-surface-hover"
              >
                <div className={cn("text-[14px] font-semibold", PATH_ACCENT[path].text)}>{p.name}</div>
                {p.why && <div className="text-[12px] leading-relaxed text-ink-muted">{p.why}</div>}
              </button>
            ))}
          </div>
        </div>
      )}

      {plan.tips.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <SectionTitle>Tips for the song</SectionTitle>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[13px] leading-relaxed text-ink-muted">
            {plan.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}

      {roadmap.sources.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <SectionTitle>Sources the model read</SectionTitle>
          {roadmap.sources.map((s) => (
            <button
              key={s.url}
              onClick={() => openUrl(s.url)}
              className="truncate text-left text-[12px] text-ink-faint hover:text-ink"
              title={s.url}
            >
              {s.title || s.url}
            </button>
          ))}
        </div>
      )}

      <div className="text-[11px] leading-relaxed text-ink-faint">
        Made by {roadmap.generated_by}
        {!roadmap.researched &&
          (roadmap.research_error
            ? ` without web research (${roadmap.research_error})`
            : " from memory, without web research")}
        . Models can get songs wrong, so check a suggestion before buying a tab.
      </div>
    </div>
  );
}

export function SongRoadmap() {
  const navigate = useNavigate();
  const profile = useAppStore((s) => s.profile);
  const draft = useAppStore((s) => s.roadmapDraft);
  const setDraft = useAppStore((s) => s.setRoadmapDraft);
  const result = useAppStore((s) => s.roadmapResult);
  const pending = useAppStore((s) => s.roadmapPending);
  const setActivePath = useAppStore((s) => s.setActivePath);
  const setActiveSkill = useAppStore((s) => s.setActiveSkill);
  const [showSettings, setShowSettings] = useState(false);
  const elapsed = useElapsedSeconds(pending?.startedAt ?? null);

  useEffect(() => {
    if (!profile) navigate("/profiles", { replace: true });
  }, [profile, navigate]);

  const status = useQuery({ queryKey: ["roadmap-settings"], queryFn: api.getRoadmapSettings });
  const { data: tabs } = useQuery({
    queryKey: ["tabs", profile?.id],
    queryFn: () => api.listTabs(profile!.id),
    enabled: !!profile,
  });

  const shown = result && profile && result.profileId === profile.id ? result : null;
  const { data: pathSkills } = useQuery({
    queryKey: ["skills", profile?.id, shown?.draft.path],
    queryFn: () => api.listSkillsByPath(profile!.id, shown!.draft.path),
    enabled: !!shown,
  });

  // The store, not this component, owns the request's progress and result, so
  // leaving the screen mid-request and coming back still shows them.
  const plan = useMutation({
    mutationFn: ({ profileId, draft }: { profileId: string; draft: RoadmapDraft }) => {
      const { setRoadmapPending } = useAppStore.getState();
      const pending = { stage: null, startedAt: Date.now(), song: draft.song };
      setRoadmapPending(pending);
      const onStage = new Channel<RoadmapStage>();
      onStage.onmessage = (stage) => setRoadmapPending({ ...pending, stage });
      return api.planSongRoadmap(
        {
          profile_id: profileId,
          song: draft.song,
          path: draft.path,
          experience: draft.experience || null,
          notes: draft.notes,
        },
        onStage,
      );
    },
    onSuccess: (roadmap, { profileId, draft }) => useAppStore.getState().setRoadmapResult({ profileId, draft, roadmap }),
    onSettled: () => useAppStore.getState().setRoadmapPending(null),
  });

  const canSubmit = !!profile && !pending && draft.song.trim().length > 0;
  function submit() {
    if (!canSubmit) return;
    plan.mutate({ profileId: profile!.id, draft: { ...draft, song: draft.song.trim() } });
  }

  function practice(skillId: string) {
    const skill = pathSkills?.find((s) => s.id === skillId);
    if (!skill || !shown) return;
    setActivePath(shown.draft.path);
    setActiveSkill(skill);
    navigate("/session/setup");
  }

  useHotkeys({
    Enter: submit,
    Escape: () => (showSettings ? setShowSettings(false) : navigate("/home")),
  });

  if (!profile) return null;
  const settings = status.data?.settings;
  const songOptions = tabSongOptions(tabs);

  return (
    <div className="flex h-screen w-screen flex-col bg-bg">
      <div className="flex h-[72px] shrink-0 items-center gap-4 border-b border-border px-12">
        <button onClick={() => navigate("/home")} className="text-lg text-ink-muted" aria-label="Back to Home">
          &larr;
        </button>
        <div className="h-6 w-px bg-border" />
        <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-roadmap-tint text-roadmap">
          <Route size={18} strokeWidth={1.75} />
        </div>
        <div className="flex-1 font-display text-lg font-semibold text-ink">Song Roadmap</div>
        <Button variant={showSettings ? "primary" : "outline"} size="sm" onClick={() => setShowSettings((s) => !s)}>
          Model settings
        </Button>
      </div>

      <div className="flex-1 overflow-auto px-12 py-8">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          {showSettings && status.data && <SettingsPanel status={status.data} />}

          <div className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="roadmap-song">Song you want to play</Label>
              <Input
                id="roadmap-song"
                autoFocus
                list="roadmap-song-options"
                value={draft.song}
                onChange={(e) => setDraft({ song: e.target.value })}
                placeholder="Song and artist, e.g. Blackbird – The Beatles"
                maxLength={200}
              />
              <datalist id="roadmap-song-options">
                {songOptions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div className="flex flex-col gap-2">
              <Label>Instrument</Label>
              <div className="flex flex-wrap gap-2">
                {PATHS.map((p) => (
                  <button
                    key={p}
                    onClick={() => setDraft({ path: p })}
                    aria-pressed={draft.path === p}
                    className={cn(
                      "flex items-center gap-2 rounded-[10px] border px-3 py-2 text-[13px] font-semibold",
                      draft.path === p
                        ? cn(PATH_ACCENT[p].tint, PATH_ACCENT[p].text, "border-current")
                        : "border-border-strong text-ink-muted hover:bg-surface-hover",
                    )}
                  >
                    <PathIcon path={p} className="h-4 w-4" />
                    {PATH_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-[200px_1fr] gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="roadmap-experience">Experience</Label>
                <select
                  id="roadmap-experience"
                  className={selectClass}
                  value={draft.experience}
                  onChange={(e) => setDraft({ experience: e.target.value })}
                >
                  <option value="">Rather not say</option>
                  {EXPERIENCE_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="roadmap-notes">Anything else (optional)</Label>
                <Input
                  id="roadmap-notes"
                  value={draft.notes}
                  onChange={(e) => setDraft({ notes: e.target.value })}
                  placeholder="Songs you can play, things you find hard..."
                  maxLength={500}
                />
              </div>
            </div>

            <div className="flex items-center gap-4">
              <Button onClick={submit} disabled={!canSubmit}>
                {pending ? <LoaderCircle size={16} className="animate-spin" /> : null}
                {pending ? "Working..." : "Build my roadmap"}
              </Button>
              <div className="min-w-0 flex-1">
                {settings?.provider === "local" && (
                  <LocalModelStatus settings={settings} onOpenSettings={() => setShowSettings(true)} />
                )}
                {settings?.provider === "cloud" && (
                  <div className="text-[12px] leading-relaxed text-ink-faint">
                    Sends the song and your {PATH_LABELS[draft.path]} practice record to Woodshed Cloud.
                  </div>
                )}
              </div>
            </div>
          </div>

          {pending && (
            <div className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-5">
              <LoaderCircle size={20} className="shrink-0 animate-spin text-roadmap" />
              <div className="flex flex-col gap-0.5">
                <div className="text-[14px] text-ink">{stageText(pending.stage, pending.song)}</div>
                <div className="text-[12px] text-ink-faint">
                  {elapsed}s. A local model can take a minute or two, longer without a graphics card.
                </div>
              </div>
            </div>
          )}

          {!pending && plan.error && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-danger/50 bg-surface p-5">
              <div className="text-[13px] leading-relaxed text-ink-muted">{String(plan.error)}</div>
              <Button variant="outline" size="sm" onClick={submit} disabled={!canSubmit}>
                Try again
              </Button>
            </div>
          )}

          {!pending && shown && (
            <RoadmapView roadmap={shown.roadmap} path={shown.draft.path} onPractice={practice} />
          )}

          {!pending && !shown && !plan.error && (
            <div className="rounded-2xl border border-dashed border-border-strong p-5 text-[13px] leading-relaxed text-ink-faint">
              Name a song and pick your instrument. Woodshed compares what the song needs with your practice so far and
              tells you whether you're ready for it. If you aren't, you get easier songs to learn first, with the reason
              for each.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
