//! Song roadmaps: someone names a song they want to play and their instrument,
//! and a language model decides from their Woodshed progress whether they're
//! ready for it. If they aren't, it suggests easier songs that build toward it
//! and explains why each one helps.
//!
//! There are two ways to get an answer:
//!   - Local: research the song with a Tavily web search (optional, needs
//!     TAVILY_API_KEY), then prompt a model running on this machine through an
//!     OpenAI-compatible API (Ollama, LM Studio, llama.cpp's llama-server...).
//!     Only the song and instrument go to Tavily. The practice record stays
//!     on this machine.
//!   - Cloud: send the song and practice record to a Woodshed server that does
//!     both steps. That server doesn't exist yet. `CloudRequest` and
//!     `CloudResponse` are the contract it should implement.
//!
//! Small local models are the main target, so the prompt is kept short (well
//! under Ollama's default 4k-token context) and the answer is parsed leniently.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use serde_json::Value;
use std::time::Duration;

pub const DEFAULT_LOCAL_URL: &str = "http://localhost:11434/v1";
pub const DEFAULT_LOCAL_MODEL: &str = "qwen3:8b";
pub const SEARCH_KEY_ENV: &str = "TAVILY_API_KEY";
pub const CLOUD_URL_ENV: &str = "WOODSHED_CLOUD_URL";

const TAVILY_URL: &str = "https://api.tavily.com/search";
const SEARCH_RESULTS: u32 = 5;
/// Per search result, so research adds well under 1k tokens to the prompt.
const SNIPPET_CHARS: usize = 500;
/// Running an 8B model on a CPU can take minutes.
const MODEL_TIMEOUT: Duration = Duration::from_secs(10 * 60);

const MAX_TECHNIQUES: usize = 6;
const MAX_GAPS: usize = 5;
const MAX_STEPPING_STONES: usize = 5;
const MAX_PRACTICE_SKILLS: usize = 3;
const MAX_TIPS: usize = 4;
const MAX_TEXT_CHARS: usize = 500;

// --- Settings --------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Provider {
    #[default]
    Local,
    Cloud,
}

/// Machine-wide, stored under the `roadmap` key of `app_settings`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct RoadmapSettings {
    pub provider: Provider,
    /// Base URL of an OpenAI-compatible API, including the `/v1`.
    pub local_url: String,
    pub local_model: String,
}

impl Default for RoadmapSettings {
    fn default() -> Self {
        Self {
            provider: Provider::Local,
            local_url: DEFAULT_LOCAL_URL.to_string(),
            local_model: DEFAULT_LOCAL_MODEL.to_string(),
        }
    }
}

impl RoadmapSettings {
    /// Blank fields go back to their defaults.
    pub fn cleaned(mut self) -> Self {
        self.local_url = self.local_url.trim().to_string();
        self.local_model = self.local_model.trim().to_string();
        if self.local_url.is_empty() {
            self.local_url = DEFAULT_LOCAL_URL.to_string();
        }
        if self.local_model.is_empty() {
            self.local_model = DEFAULT_LOCAL_MODEL.to_string();
        }
        self
    }
}

fn env_value(name: &str) -> Option<String> {
    std::env::var(name).ok().map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

pub fn search_key() -> Option<String> {
    env_value(SEARCH_KEY_ENV)
}

pub fn cloud_url() -> Option<String> {
    env_value(CLOUD_URL_ENV)
}

// --- What we know about the player -------------------------------------------------

/// The name the model sees for a practice path. Paths added later get their id
/// in title case ("slide_guitar" -> "Slide Guitar") until they're listed here.
pub fn instrument_label(path: &str) -> String {
    match path {
        "rhythm" => "Rhythm Guitar".into(),
        "lead" => "Lead Guitar".into(),
        "bass" => "Bass Guitar".into(),
        "ukulele" => "Ukulele".into(),
        other => other
            .split('_')
            .filter(|w| !w.is_empty())
            .map(|w| {
                let mut c = w.chars();
                c.next().map(|f| f.to_uppercase().chain(c).collect::<String>()).unwrap_or_default()
            })
            .collect::<Vec<_>>()
            .join(" "),
    }
}

/// Whether tab play-along results say anything about this instrument.
pub fn uses_tabs(path: &str) -> bool {
    matches!(path, "rhythm" | "lead" | "bass" | "ukulele")
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SkillProgress {
    pub id: String,
    pub category: String,
    pub name: String,
    /// What the skill drills (chords, scales, keys...), from its config.
    pub covers: Vec<String>,
    pub reps: i64,
    pub mastery_reps: i32,
    pub sessions: i64,
    pub best_tempo: Option<i32>,
    /// How the latest session felt, from post-session feedback.
    pub last_difficulty: Option<String>,
    pub last_practiced_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PlayedSong {
    pub title: String,
    pub artist: String,
    pub runs: i64,
    pub completed: bool,
    /// Best first-try accuracy over all runs, 0 to 1.
    pub best_accuracy: Option<f64>,
}

/// Everything the model gets to judge readiness from.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Ability {
    pub path: String,
    pub instrument: String,
    /// Self-reported, e.g. "1–3 years". None when not given.
    pub experience: Option<String>,
    /// Anything else the player wanted to say ("I can play Wonderwall").
    pub notes: String,
    pub practice_minutes: i64,
    pub skills: Vec<SkillProgress>,
    pub played_songs: Vec<PlayedSong>,
}

// --- The answer --------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Verdict {
    Ready,
    Almost,
    NotYet,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SongInfo {
    pub title: String,
    pub artist: String,
    /// beginner, intermediate, advanced or expert; empty when unknown.
    pub difficulty: String,
    pub techniques: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SteppingStone {
    pub title: String,
    pub artist: String,
    pub why: String,
    pub builds: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SkillPick {
    pub skill_id: String,
    pub name: String,
    pub why: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Plan {
    pub verdict: Verdict,
    pub summary: String,
    pub song: SongInfo,
    pub gaps: Vec<String>,
    /// Easiest first.
    pub stepping_stones: Vec<SteppingStone>,
    /// Woodshed skills worth drilling, all known ids.
    pub practice_skills: Vec<SkillPick>,
    pub tips: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Source {
    pub title: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Roadmap {
    pub plan: Plan,
    pub sources: Vec<Source>,
    /// Which model wrote this, for the footer.
    pub generated_by: String,
    /// False when there was no web research, so the model worked from memory.
    pub researched: bool,
    /// Why the web search failed, when it did. The plan is still made without it.
    pub research_error: Option<String>,
    pub generated_at: DateTime<Utc>,
}

/// The model's answer as it came back. Everything is optional so a small model
/// that drops a field still gives a usable plan.
#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct RawPlan {
    pub verdict: String,
    pub summary: String,
    pub song: RawSong,
    pub gaps: Vec<String>,
    pub stepping_stones: Vec<RawStone>,
    pub practice_skills: Vec<RawSkillPick>,
    pub tips: Vec<String>,
}

#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct RawSong {
    pub title: String,
    pub artist: String,
    pub difficulty: String,
    pub techniques: Vec<String>,
}

#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct RawStone {
    pub title: String,
    pub artist: String,
    pub why: String,
    pub builds: Vec<String>,
}

#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct RawSkillPick {
    pub skill_id: String,
    pub why: String,
}

// --- Cloud contract ------------------------------------------------------------------

/// What the app POSTs to `{WOODSHED_CLOUD_URL}/v1/roadmap`.
#[derive(Debug, Serialize)]
pub struct CloudRequest<'a> {
    pub song: &'a str,
    pub ability: &'a Ability,
}

/// What the server answers with. `plan` has the same shape the local model is
/// asked for (see `plan_schema`); the app validates it the same way.
#[derive(Debug, Deserialize)]
pub struct CloudResponse {
    pub plan: RawPlan,
    #[serde(default)]
    pub sources: Vec<Source>,
    #[serde(default)]
    pub model: String,
}

// --- Cleaning up the model's answer --------------------------------------------------

fn clip(s: &str, max: usize) -> String {
    let s = s.trim();
    match s.char_indices().nth(max) {
        Some((i, _)) => format!("{}…", s[..i].trim_end()),
        None => s.to_string(),
    }
}

fn clean_list(items: Vec<String>, max: usize) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for item in items {
        let item = clip(&item, MAX_TEXT_CHARS);
        if !item.is_empty() && !out.iter().any(|o| o.eq_ignore_ascii_case(&item)) {
            out.push(item);
        }
        if out.len() == max {
            break;
        }
    }
    out
}

fn same_title(a: &str, b: &str) -> bool {
    let norm = |s: &str| {
        s.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect::<String>()
    };
    let (a, b) = (norm(a), norm(b));
    !a.is_empty() && a == b
}

fn parse_verdict(raw: &str, has_stones: bool) -> Verdict {
    let v = raw.trim().to_lowercase().replace([' ', '-'], "_");
    match v.as_str() {
        "ready" | "ready_now" | "yes" => Verdict::Ready,
        "almost" | "almost_ready" | "close" | "nearly" => Verdict::Almost,
        "not_yet" | "not_ready" | "no" => Verdict::NotYet,
        _ if has_stones => Verdict::NotYet,
        _ => Verdict::Almost,
    }
}

/// The JSON object in a model's reply: skips `<think>` blocks, code fences and
/// any chatter around it.
pub fn extract_json(reply: &str) -> Option<&str> {
    let mut text = reply;
    if let Some(end) = text.rfind("</think>") {
        text = &text[end + "</think>".len()..];
    } else if text.contains("<think>") {
        // Ran out of room before it finished thinking.
        return None;
    }
    let start = text.find('{')?;
    let end = text.rfind('}')?;
    (end > start).then(|| &text[start..=end])
}

/// Turns whatever the model said into a plan the UI can trust: known skill ids
/// only, no empty or repeated entries, lists capped, the target song not
/// suggested as a step toward itself.
pub fn clean_plan(raw: RawPlan, song_query: &str, skills: &[SkillProgress]) -> Result<Plan, String> {
    let song = SongInfo {
        title: match clip(&raw.song.title, 120) {
            t if t.is_empty() => clip(song_query, 120),
            t => t,
        },
        artist: clip(&raw.song.artist, 120),
        difficulty: match raw.song.difficulty.trim().to_lowercase().as_str() {
            d @ ("beginner" | "intermediate" | "advanced" | "expert") => d.to_string(),
            _ => String::new(),
        },
        techniques: clean_list(raw.song.techniques, MAX_TECHNIQUES),
    };

    let mut stepping_stones: Vec<SteppingStone> = Vec::new();
    for s in raw.stepping_stones {
        let title = clip(&s.title, 120);
        if title.is_empty()
            || same_title(&title, &song.title)
            || stepping_stones.iter().any(|o| same_title(&o.title, &title))
        {
            continue;
        }
        stepping_stones.push(SteppingStone {
            title,
            artist: clip(&s.artist, 120),
            why: clip(&s.why, MAX_TEXT_CHARS),
            builds: clean_list(s.builds, 4),
        });
        if stepping_stones.len() == MAX_STEPPING_STONES {
            break;
        }
    }

    let mut practice_skills: Vec<SkillPick> = Vec::new();
    for p in raw.practice_skills {
        let id = p.skill_id.trim();
        let Some(skill) = skills.iter().find(|s| s.id == id) else { continue };
        if practice_skills.iter().any(|o| o.skill_id == skill.id) {
            continue;
        }
        practice_skills.push(SkillPick {
            skill_id: skill.id.clone(),
            name: skill.name.clone(),
            why: clip(&p.why, MAX_TEXT_CHARS),
        });
        if practice_skills.len() == MAX_PRACTICE_SKILLS {
            break;
        }
    }

    let summary = clip(&raw.summary, 1_000);
    if summary.is_empty() && stepping_stones.is_empty() && song.techniques.is_empty() {
        return Err("The model's answer was empty. Try again, or pick a bigger model.".into());
    }

    Ok(Plan {
        verdict: parse_verdict(&raw.verdict, !stepping_stones.is_empty()),
        summary,
        song,
        gaps: clean_list(raw.gaps, MAX_GAPS),
        stepping_stones,
        practice_skills,
        tips: clean_list(raw.tips, MAX_TIPS),
    })
}

/// `extract_json` then `clean_plan`, with errors worth showing to the player.
pub fn parse_reply(reply: &str, song_query: &str, skills: &[SkillProgress]) -> Result<Plan, String> {
    let json = extract_json(reply).ok_or_else(|| {
        if reply.contains("<think>") && !reply.contains("</think>") {
            "The model ran out of room while thinking. Try again, or use a non-thinking model.".to_string()
        } else {
            format!("The model didn't answer with JSON. It said: \"{}\"", clip(reply, 200))
        }
    })?;
    let raw: RawPlan = serde_json::from_str(json)
        .map_err(|e| format!("Couldn't read the model's answer ({e}). Try again, or pick a bigger model."))?;
    clean_plan(raw, song_query, skills)
}

// --- Prompt --------------------------------------------------------------------------

pub const SYSTEM_PROMPT: &str = r#"You are the practice coach inside Woodshed, a music practice app. A student names a song they want to play on their instrument. Using what you know about the song, the web research provided and the student's practice record, decide whether they are ready to learn it now. If they aren't, suggest easier real songs that build the skills the song needs.

Rules:
- verdict: "ready" if their skills already cover what the song needs, "almost" if one or two gaps can be closed while learning the song, "not_yet" if they should learn easier songs first.
- Judge from the practice record and what the student says about themselves. An empty practice record doesn't make someone a beginner if they say they have years of experience.
- song.techniques: the specific techniques this song needs on this instrument (chords, riffs, picking, rhythms, tempo).
- gaps: techniques the song needs that the student hasn't shown yet. Empty if none.
- stepping_stones: 0 to 5 well-known songs, easiest first. Each must be easier than the target and practice something the target needs. Only name songs you're sure exist, with the correct artist. Never invent a song. Use an empty list when the verdict is "ready".
- why: one or two sentences linking that song to a specific part of the target.
- practice_skills: up to 3 Woodshed skills, by id from the student's skill list, that close the gaps.
- tips: up to 4 short, concrete tips for learning the target song.
- If the research seems to be about a different song, rely on your own knowledge and say so in the summary.
- Talk to the student as "you". Plain words, no hype.

Reply with only a JSON object in this shape:
{"song":{"title":"","artist":"","difficulty":"beginner|intermediate|advanced|expert","techniques":[""]},"gaps":[""],"verdict":"ready|almost|not_yet","summary":"2-3 sentences","stepping_stones":[{"title":"","artist":"","why":"","builds":[""]}],"practice_skills":[{"skill_id":"","why":""}],"tips":[""]}"#;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WebResult {
    pub title: String,
    pub url: String,
    pub content: String,
}

fn practiced_line(s: &SkillProgress) -> String {
    let mut line = format!("- {} | {}", s.id, s.name);
    if !s.covers.is_empty() {
        line += &format!(" | covers {}", s.covers.join(", "));
    }
    line += &format!(" | {}/{} reps, {} sessions", s.reps, s.mastery_reps, s.sessions);
    if let Some(bpm) = s.best_tempo {
        line += &format!(", best {bpm} bpm");
    }
    if let Some(d) = &s.last_difficulty {
        line += &format!(", last felt \"{}\"", d.replace('_', " "));
    }
    line
}

pub fn user_prompt(song: &str, ability: &Ability, research: &[WebResult]) -> String {
    let mut p = format!("Song: {}\nInstrument: {}\n\nStudent:\n", song.trim(), ability.instrument);
    p += &format!(
        "- Experience (their own words): {}\n",
        ability.experience.as_deref().unwrap_or("not given")
    );
    if !ability.notes.trim().is_empty() {
        p += &format!("- They say: {}\n", ability.notes.trim());
    }
    if ability.practice_minutes > 0 {
        p += &format!("- Practiced {} in Woodshed for {} minutes in total\n", ability.instrument, ability.practice_minutes);
    } else {
        p += &format!("- No {} practice logged in Woodshed yet\n", ability.instrument);
    }

    // Unpracticed skills only need enough to be recommended, which keeps the
    // prompt short on paths with many skills.
    let (practiced, unpracticed): (Vec<_>, Vec<_>) = ability.skills.iter().partition(|s| s.reps > 0);
    if practiced.is_empty() {
        p += "\nWoodshed skills they've practiced: none yet\n";
    } else {
        p += "\nWoodshed skills they've practiced (id | name | what it drills | progress):\n";
        for s in practiced {
            p += &practiced_line(s);
            p.push('\n');
        }
    }
    if !unpracticed.is_empty() {
        p += "\nWoodshed skills not practiced yet (id: name):\n";
        for s in unpracticed {
            p += &format!("- {}: {}\n", s.id, s.name);
        }
    }

    if !ability.played_songs.is_empty() {
        p += "\nSongs they've played along to in Woodshed (best first-try accuracy):\n";
        for s in &ability.played_songs {
            let by = if s.artist.trim().is_empty() { String::new() } else { format!(" by {}", s.artist) };
            let acc = s.best_accuracy.map(|a| format!("{:.0}%", a * 100.0)).unwrap_or_else(|| "n/a".into());
            let done = if s.completed { "finished" } else { "not finished yet" };
            p += &format!("- {}{by}: {acc}, {} runs, {done}\n", s.title, s.runs);
        }
    }

    if research.is_empty() {
        p += "\nNo web research is available. Work from what you know about the song.\n";
    } else {
        p += "\nWeb research about the song:\n";
        for (i, r) in research.iter().enumerate() {
            p += &format!("[{}] {} ({})\n{}\n", i + 1, r.title, r.url, r.content);
        }
    }
    p
}

/// JSON schema for the answer, for servers that support structured output.
/// Written by hand rather than with `json!` because serde_json sorts object
/// keys, and the order matters: the model fills fields in this order, so it
/// works out the song and the gaps before it gives a verdict.
pub fn plan_schema(skill_ids: &[String]) -> String {
    let skill_id = if skill_ids.is_empty() {
        r#"{"type":"string"}"#.to_string()
    } else {
        format!(r#"{{"type":"string","enum":{}}}"#, serde_json::to_string(skill_ids).unwrap_or_default())
    };
    let strings = r#"{"type":"array","items":{"type":"string"}}"#;
    format!(
        r#"{{"type":"object","properties":{{"song":{{"type":"object","properties":{{"title":{{"type":"string"}},"artist":{{"type":"string"}},"difficulty":{{"type":"string","enum":["beginner","intermediate","advanced","expert"]}},"techniques":{strings}}},"required":["title","artist","difficulty","techniques"]}},"gaps":{strings},"verdict":{{"type":"string","enum":["ready","almost","not_yet"]}},"summary":{{"type":"string"}},"stepping_stones":{{"type":"array","items":{{"type":"object","properties":{{"title":{{"type":"string"}},"artist":{{"type":"string"}},"why":{{"type":"string"}},"builds":{strings}}},"required":["title","artist","why","builds"]}}}},"practice_skills":{{"type":"array","items":{{"type":"object","properties":{{"skill_id":{skill_id},"why":{{"type":"string"}}}},"required":["skill_id","why"]}}}},"tips":{strings}}},"required":["song","gaps","verdict","summary","stepping_stones","practice_skills","tips"]}}"#
    )
}

// --- Web research (Tavily) -----------------------------------------------------------

pub fn search_query(song: &str, path: &str) -> String {
    let angle = match path {
        "rhythm" => "guitar chords strumming",
        "lead" => "guitar solo lead tab",
        "bass" => "bass line tab",
        "ukulele" => "ukulele chords",
        _ => "lesson",
    };
    format!("{} {angle} difficulty", song.trim())
}

/// Pulls a readable message out of an error body from Tavily or a model server.
pub fn error_message(body: &str) -> String {
    let parsed: Option<Value> = serde_json::from_str(body).ok();
    let found = parsed.as_ref().and_then(|v| {
        [&v["error"]["message"], &v["error"], &v["detail"]["error"], &v["detail"], &v["message"]]
            .into_iter()
            .find_map(|f| f.as_str().map(str::to_string))
    });
    clip(&found.unwrap_or_else(|| body.to_string()), 300)
}

pub async fn research_song(song: &str, path: &str, key: &str) -> Result<Vec<WebResult>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    let body = serde_json::json!({
        "query": search_query(song, path),
        "search_depth": "basic",
        "max_results": SEARCH_RESULTS,
    });
    let resp = client
        .post(TAVILY_URL)
        .bearer_auth(key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Couldn't reach Tavily: {e}"))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("Tavily search failed ({status}): {}", error_message(&text)));
    }
    let v: Value = serde_json::from_str(&text).map_err(|e| format!("Unexpected answer from Tavily: {e}"))?;
    Ok(v["results"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|r| {
            Some(WebResult {
                title: clip(r["title"].as_str()?, 150),
                url: r["url"].as_str()?.to_string(),
                content: clip(&r["content"].as_str().unwrap_or_default().replace('\n', " "), SNIPPET_CHARS),
            })
        })
        .collect())
}

// --- Local model (OpenAI-compatible API) ---------------------------------------------

/// Accepts "http://localhost:11434" as well as ".../v1": a bare host gets `/v1`,
/// which is where Ollama, LM Studio and llama-server all serve the API.
pub fn normalize_base_url(url: &str) -> Result<String, String> {
    let mut parsed = reqwest::Url::parse(url.trim())
        .map_err(|_| format!("\"{url}\" isn't a valid URL. Try {DEFAULT_LOCAL_URL}."))?;
    if parsed.path() == "/" || parsed.path().is_empty() {
        parsed.set_path("/v1");
    }
    Ok(parsed.as_str().trim_end_matches('/').to_string())
}

fn connect_error(e: &reqwest::Error, base: &str) -> String {
    if e.is_timeout() {
        "The model took more than 10 minutes. Try a smaller model.".into()
    } else if e.is_connect() {
        format!("Couldn't reach a model server at {base}. Start Ollama (or LM Studio) and try again.")
    } else {
        format!("Couldn't talk to the model server at {base}: {e}")
    }
}

/// Names of the models the local server has, for the settings dropdown.
pub async fn list_models(url: &str) -> Result<Vec<String>, String> {
    let base = normalize_base_url(url)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(4))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client.get(format!("{base}/models")).send().await.map_err(|e| connect_error(&e, &base))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("{base}/models answered {status}: {}", error_message(&text)));
    }
    let v: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut names: Vec<String> = v["data"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|m| m["id"].as_str().map(str::to_string))
        .collect();
    names.sort();
    Ok(names)
}

#[derive(Serialize)]
struct Message<'a> {
    role: &'static str,
    content: &'a str,
}

#[derive(Serialize)]
struct JsonSchemaFormat<'a> {
    name: &'static str,
    strict: bool,
    schema: &'a RawValue,
}

#[derive(Serialize)]
struct ResponseFormat<'a> {
    r#type: &'static str,
    json_schema: JsonSchemaFormat<'a>,
}

#[derive(Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    messages: [Message<'a>; 2],
    temperature: f32,
    stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    response_format: Option<ResponseFormat<'a>>,
}

/// Qwen3 models think out loud before answering unless told not to. On a CPU
/// that can add minutes, and it can overflow a 4k context before the answer.
pub fn system_prompt_for(model: &str) -> String {
    if model.to_lowercase().contains("qwen3") {
        format!("{SYSTEM_PROMPT}\n/no_think")
    } else {
        SYSTEM_PROMPT.to_string()
    }
}

/// Sends the prompt and returns the reply text. Asks for structured output and
/// retries without it for servers that don't support it.
pub async fn ask_local(url: &str, model: &str, system: &str, user: &str, schema: &str) -> Result<String, String> {
    let base = normalize_base_url(url)?;
    let endpoint = format!("{base}/chat/completions");
    let schema = RawValue::from_string(schema.to_string()).map_err(|e| e.to_string())?;
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(5))
        .timeout(MODEL_TIMEOUT)
        .build()
        .map_err(|e| e.to_string())?;

    let mut structured = true;
    loop {
        let request = ChatRequest {
            model,
            messages: [Message { role: "system", content: system }, Message { role: "user", content: user }],
            temperature: 0.3,
            stream: false,
            response_format: structured.then(|| ResponseFormat {
                r#type: "json_schema",
                json_schema: JsonSchemaFormat { name: "song_roadmap", strict: true, schema: &schema },
            }),
        };
        let resp = client.post(&endpoint).json(&request).send().await.map_err(|e| connect_error(&e, &base))?;
        let status = resp.status();
        let text = resp.text().await.map_err(|e| e.to_string())?;

        if status.is_success() {
            let v: Value = serde_json::from_str(&text)
                .map_err(|e| format!("Unexpected answer from the model server: {e}"))?;
            return v["choices"][0]["message"]["content"]
                .as_str()
                .map(str::to_string)
                .ok_or_else(|| "The model server sent back no message.".to_string());
        }

        let message = error_message(&text);
        let lower = message.to_lowercase();
        if structured
            && (status.as_u16() == 400 || status.as_u16() == 422)
            && (lower.contains("response_format") || lower.contains("schema"))
        {
            structured = false;
            continue;
        }
        return Err(if status.as_u16() == 404 && lower.contains("model") {
            format!("{message}. Download it with `ollama pull {model}`, or pick another model in settings.")
        } else if status.as_u16() == 404 {
            format!("Nothing answered at {endpoint}. Check the server URL in settings (it usually ends in /v1).")
        } else {
            format!("The model server answered {status}: {message}")
        });
    }
}

// --- Cloud ---------------------------------------------------------------------------

pub async fn ask_cloud(base: &str, request: &CloudRequest<'_>) -> Result<CloudResponse, String> {
    let endpoint = format!("{}/v1/roadmap", base.trim_end_matches('/'));
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .post(&endpoint)
        .json(request)
        .send()
        .await
        .map_err(|e| format!("Couldn't reach Woodshed Cloud: {e}"))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("Woodshed Cloud answered {status}: {}", error_message(&text)));
    }
    serde_json::from_str(&text).map_err(|e| format!("Unexpected answer from Woodshed Cloud: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn skill(id: &str, name: &str, reps: i64) -> SkillProgress {
        SkillProgress {
            id: id.into(),
            category: "Chords".into(),
            name: name.into(),
            covers: vec!["E".into(), "A".into(), "D".into()],
            reps,
            mastery_reps: 200,
            sessions: if reps > 0 { 3 } else { 0 },
            best_tempo: (reps > 0).then_some(90),
            last_difficulty: (reps > 0).then(|| "just_right".into()),
            last_practiced_at: None,
        }
    }

    fn ability() -> Ability {
        Ability {
            path: "rhythm".into(),
            instrument: "Rhythm Guitar".into(),
            experience: Some("Less than a year".into()),
            notes: "I can play Horse with No Name".into(),
            practice_minutes: 95,
            skills: vec![
                skill("rhythm.open_chords_basic", "Open Chords (Basic)", 150),
                skill("rhythm.barre_chords", "Barre Chords", 0),
            ],
            played_songs: vec![PlayedSong {
                title: "Horse with No Name".into(),
                artist: "America".into(),
                runs: 4,
                completed: true,
                best_accuracy: Some(0.87),
            }],
        }
    }

    const GOOD_REPLY: &str = r#"{
        "song": {"title": "Wonderwall", "artist": "Oasis", "difficulty": "Beginner", "techniques": ["Em7, G, Dsus4, A7sus4 shapes", "16th-note strumming", "16th-note strumming"]},
        "gaps": ["Steady 16th-note strumming at 87 bpm"],
        "verdict": "almost",
        "summary": "You know the shapes. The strumming is the work.",
        "stepping_stones": [
            {"title": "Horse with No Name", "artist": "America", "why": "Two-chord strumming.", "builds": ["strumming"]},
            {"title": "Wonderwall", "artist": "Oasis", "why": "The song itself.", "builds": []},
            {"title": "", "artist": "Nobody", "why": "Blank title.", "builds": []}
        ],
        "practice_skills": [
            {"skill_id": "rhythm.open_chords_basic", "why": "Shapes"},
            {"skill_id": "rhythm.made_up", "why": "Not a real skill"},
            {"skill_id": "rhythm.open_chords_basic", "why": "Duplicate"}
        ],
        "tips": ["Anchor your pinky and ring finger on the B and high E strings."]
    }"#;

    #[test]
    fn extracts_json_from_chatty_replies() {
        assert_eq!(extract_json(r#"{"a":1}"#), Some(r#"{"a":1}"#));
        assert_eq!(extract_json("Sure! ```json\n{\"a\":1}\n``` Hope that helps."), Some(r#"{"a":1}"#));
        assert_eq!(
            extract_json("<think>The user wants {something}.</think>\n{\"a\":1}"),
            Some(r#"{"a":1}"#)
        );
        assert_eq!(extract_json("<think>still thinking about {it"), None);
        assert_eq!(extract_json("no json here"), None);
    }

    #[test]
    fn cleans_up_the_plan() {
        let a = ability();
        let plan = parse_reply(GOOD_REPLY, "wonderwall", &a.skills).unwrap();
        assert_eq!(plan.verdict, Verdict::Almost);
        assert_eq!(plan.song.difficulty, "beginner");
        assert_eq!(plan.song.techniques.len(), 2, "duplicates dropped");
        // The target song and the blank entry are dropped.
        assert_eq!(plan.stepping_stones.len(), 1);
        assert_eq!(plan.stepping_stones[0].title, "Horse with No Name");
        // Unknown and repeated skill ids are dropped; names come from Woodshed.
        assert_eq!(plan.practice_skills.len(), 1);
        assert_eq!(plan.practice_skills[0].name, "Open Chords (Basic)");
    }

    #[test]
    fn tolerates_missing_fields_and_odd_verdicts() {
        let plan = parse_reply(
            r#"{"verdict": "Not ready", "summary": "Learn barre chords first."}"#,
            "Creep - Radiohead",
            &[],
        )
        .unwrap();
        assert_eq!(plan.verdict, Verdict::NotYet);
        assert_eq!(plan.song.title, "Creep - Radiohead", "falls back to what was searched");
        assert!(plan.stepping_stones.is_empty());

        assert_eq!(parse_verdict("READY", false), Verdict::Ready);
        assert_eq!(parse_verdict("almost-ready", false), Verdict::Almost);
        assert_eq!(parse_verdict("¯\\_(ツ)_/¯", true), Verdict::NotYet);
        assert_eq!(parse_verdict("", false), Verdict::Almost);
    }

    #[test]
    fn rejects_empty_or_non_json_answers() {
        assert!(parse_reply("{}", "x", &[]).unwrap_err().contains("empty"));
        assert!(parse_reply("I can't help with that.", "x", &[]).unwrap_err().contains("didn't answer with JSON"));
        assert!(parse_reply("<think>hmm", "x", &[]).unwrap_err().contains("ran out of room"));
        assert!(parse_reply("{not json}", "x", &[]).unwrap_err().contains("Couldn't read"));
    }

    #[test]
    fn caps_long_lists_and_text() {
        let stones: Vec<String> = (0..10)
            .map(|i| format!(r#"{{"title":"Song {i}","artist":"A","why":"{}","builds":[]}}"#, "x".repeat(900)))
            .collect();
        let reply = format!(r#"{{"summary":"ok","stepping_stones":[{}]}}"#, stones.join(","));
        let plan = parse_reply(&reply, "Target", &[]).unwrap();
        assert_eq!(plan.stepping_stones.len(), MAX_STEPPING_STONES);
        assert!(plan.stepping_stones[0].why.chars().count() <= MAX_TEXT_CHARS + 1);
    }

    #[test]
    fn prompt_describes_the_player_and_research() {
        let a = ability();
        let research = vec![WebResult {
            title: "Wonderwall chords".into(),
            url: "https://example.com/wonderwall".into(),
            content: "Uses Em7, G, Dsus4 and A7sus4 with a capo on 2.".into(),
        }];
        let p = user_prompt("Wonderwall", &a, &research);
        assert!(p.contains("Instrument: Rhythm Guitar"));
        assert!(p.contains("Experience (their own words): Less than a year"));
        assert!(p.contains("- rhythm.open_chords_basic | Open Chords (Basic) | covers E, A, D | 150/200 reps, 3 sessions, best 90 bpm, last felt \"just right\""));
        assert!(p.contains("not practiced yet (id: name):\n- rhythm.barre_chords: Barre Chords\n"));
        assert!(p.contains("Horse with No Name by America: 87%, 4 runs, finished"));
        assert!(p.contains("[1] Wonderwall chords (https://example.com/wonderwall)"));

        let mut empty = Ability { practice_minutes: 0, played_songs: vec![], experience: None, notes: String::new(), ..a };
        empty.skills[0].reps = 0;
        let p = user_prompt("Wonderwall", &empty, &[]);
        assert!(p.contains("Experience (their own words): not given"));
        assert!(p.contains("practiced: none yet"));
        assert!(p.contains("No Rhythm Guitar practice logged"));
        assert!(p.contains("No web research is available"));
        assert!(!p.contains("Songs they've played along to"));
    }

    #[test]
    fn prompt_fits_a_small_context() {
        // Ollama defaults to a 4k-token context. At ~4 characters per token,
        // 9k characters leaves ~1.7k tokens for the answer. Worst case: the
        // biggest path (Rhythm, 18 skills) with every skill practiced.
        let mut a = ability();
        a.skills = (0..18)
            .map(|i| SkillProgress {
                covers: ["Dsus2", "Dsus4", "Asus2", "Asus4", "Cadd9", "Gadd9", "Cmaj7", "Am7", "Dm7"]
                    .map(String::from)
                    .to_vec(),
                ..skill(&format!("rhythm.some_skill_{i}"), "Some Longer Skill Name", 150)
            })
            .collect();
        a.played_songs = vec![a.played_songs[0].clone(); 8];
        let research: Vec<WebResult> = (0..SEARCH_RESULTS)
            .map(|i| WebResult {
                title: format!("Result {i}"),
                url: format!("https://example.com/{i}"),
                content: "x".repeat(SNIPPET_CHARS),
            })
            .collect();
        let chars = system_prompt_for("qwen3:8b").len() + user_prompt("Some Song", &a, &research).len();
        assert!(chars < 9_000, "prompt is {chars} chars");
    }

    #[test]
    fn schema_is_valid_json_in_the_intended_order() {
        let schema = plan_schema(&["rhythm.barre_chords".to_string()]);
        let v: Value = serde_json::from_str(&schema).unwrap();
        assert_eq!(
            v["properties"]["practice_skills"]["items"]["properties"]["skill_id"]["enum"][0],
            "rhythm.barre_chords"
        );
        let order: Vec<usize> = ["\"song\"", "\"gaps\"", "\"verdict\"", "\"summary\"", "\"stepping_stones\""]
            .iter()
            .map(|k| schema.find(k).unwrap())
            .collect();
        assert!(order.windows(2).all(|w| w[0] < w[1]), "song and gaps come before the verdict");

        let open: Value = serde_json::from_str(&plan_schema(&[])).unwrap();
        assert!(open["properties"]["practice_skills"]["items"]["properties"]["skill_id"]["enum"].is_null());
    }

    #[test]
    fn normalizes_server_urls() {
        assert_eq!(normalize_base_url("http://localhost:11434").unwrap(), "http://localhost:11434/v1");
        assert_eq!(normalize_base_url("http://localhost:11434/").unwrap(), "http://localhost:11434/v1");
        assert_eq!(normalize_base_url(" http://localhost:1234/v1/ ").unwrap(), "http://localhost:1234/v1");
        assert!(normalize_base_url("localhost").is_err());
    }

    #[test]
    fn reads_error_bodies_from_each_server() {
        assert_eq!(
            error_message(r#"{"error":{"message":"model \"qwen3:8b\" not found, try pulling it first"}}"#),
            "model \"qwen3:8b\" not found, try pulling it first"
        );
        assert_eq!(error_message(r#"{"error":"bad request"}"#), "bad request");
        assert_eq!(error_message(r#"{"detail":{"error":"Unauthorized: missing or invalid API key."}}"#), "Unauthorized: missing or invalid API key.");
        assert_eq!(error_message("Bad Gateway"), "Bad Gateway");
    }

    #[test]
    fn labels_paths_added_later() {
        assert_eq!(instrument_label("bass"), "Bass Guitar");
        assert_eq!(instrument_label("slide_guitar"), "Slide Guitar");
        assert_eq!(search_query("Halo", "slide_guitar"), "Halo lesson difficulty");
    }

    #[test]
    fn only_qwen3_is_told_not_to_think() {
        assert!(system_prompt_for("qwen3:8b").ends_with("/no_think"));
        assert!(system_prompt_for("Qwen/Qwen3-4B-GGUF").ends_with("/no_think"));
        assert!(!system_prompt_for("llama3.2:3b").contains("/no_think"));
    }

    #[test]
    fn search_query_is_instrument_specific() {
        assert_eq!(search_query(" Hysteria - Muse ", "bass"), "Hysteria - Muse bass line tab difficulty");
        assert!(search_query("Blackbird", "lead").contains("guitar"));
    }

    // --- Against a mock model server ---

    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    /// Answers each connection with the next canned (status, body) and returns
    /// the request bodies it received.
    async fn mock_server(responses: Vec<(u16, String)>) -> (String, tokio::task::JoinHandle<Vec<String>>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let handle = tokio::spawn(async move {
            let mut bodies = Vec::new();
            for (status, body) in responses {
                let (mut sock, _) = listener.accept().await.unwrap();
                let mut buf = Vec::new();
                let mut chunk = [0u8; 8192];
                loop {
                    let n = sock.read(&mut chunk).await.unwrap();
                    buf.extend_from_slice(&chunk[..n]);
                    let text = String::from_utf8_lossy(&buf).into_owned();
                    if let Some(end) = text.find("\r\n\r\n") {
                        let len = text[..end]
                            .lines()
                            .find_map(|l| l.to_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse().unwrap()))
                            .unwrap_or(0usize);
                        if buf.len() >= end + 4 + len {
                            bodies.push(String::from_utf8_lossy(&buf[end + 4..end + 4 + len]).into_owned());
                            break;
                        }
                    }
                    if n == 0 {
                        break;
                    }
                }
                let reply = format!(
                    "HTTP/1.1 {status} X\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                    body.len()
                );
                sock.write_all(reply.as_bytes()).await.unwrap();
            }
            bodies
        });
        (url, handle)
    }

    fn chat_reply(content: &str) -> String {
        serde_json::json!({ "choices": [{ "message": { "role": "assistant", "content": content } }] }).to_string()
    }

    #[tokio::test]
    async fn asks_a_local_server_for_structured_output() {
        // Qwen3 with /no_think still sends an empty think block first.
        let content = format!("<think>\n\n</think>\n\n{GOOD_REPLY}");
        let (url, server) = mock_server(vec![(200, chat_reply(&content))]).await;
        let schema = plan_schema(&["rhythm.open_chords_basic".to_string()]);
        // A bare host gets /v1 added.
        let reply = ask_local(&url, "qwen3:8b", &system_prompt_for("qwen3:8b"), "Song: Wonderwall", &schema)
            .await
            .unwrap();
        let plan = parse_reply(&reply, "Wonderwall", &ability().skills).unwrap();
        assert_eq!(plan.song.title, "Wonderwall");

        let sent: Value = serde_json::from_str(&server.await.unwrap()[0]).unwrap();
        assert_eq!(sent["model"], "qwen3:8b");
        assert_eq!(sent["messages"][1]["content"], "Song: Wonderwall");
        assert_eq!(sent["response_format"]["type"], "json_schema");
        assert_eq!(sent["response_format"]["json_schema"]["schema"]["properties"]["verdict"]["enum"][0], "ready");
    }

    #[tokio::test]
    async fn retries_without_structured_output_when_unsupported() {
        let (url, server) = mock_server(vec![
            (400, r#"{"error":{"message":"response_format type json_schema is not supported"}}"#.into()),
            (200, chat_reply(GOOD_REPLY)),
        ])
        .await;
        let reply = ask_local(&format!("{url}/v1"), "some-model", "sys", "user", &plan_schema(&[])).await.unwrap();
        assert!(reply.contains("Wonderwall"));
        let bodies = server.await.unwrap();
        assert!(bodies[0].contains("response_format"));
        assert!(!bodies[1].contains("response_format"));
    }

    #[tokio::test]
    async fn explains_a_missing_model() {
        let (url, _server) = mock_server(vec![(
            404,
            r#"{"error":{"message":"model \"qwen3:8b\" not found, try pulling it first"}}"#.into(),
        )])
        .await;
        let err = ask_local(&url, "qwen3:8b", "sys", "user", &plan_schema(&[])).await.unwrap_err();
        assert!(err.contains("ollama pull qwen3:8b"), "{err}");
    }

    #[tokio::test]
    async fn explains_when_no_server_is_running() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        drop(listener);
        let err = ask_local(&url, "qwen3:8b", "sys", "user", &plan_schema(&[])).await.unwrap_err();
        assert!(err.contains("Couldn't reach a model server"), "{err}");
        let err = list_models(&url).await.unwrap_err();
        assert!(err.contains("Couldn't reach a model server"), "{err}");
    }

    #[tokio::test]
    async fn lists_local_models_sorted() {
        let (url, _server) = mock_server(vec![(200, r#"{"data":[{"id":"qwen3:8b"},{"id":"llama3.2:3b"}]}"#.into())]).await;
        assert_eq!(list_models(&url).await.unwrap(), vec!["llama3.2:3b", "qwen3:8b"]);
    }

    #[test]
    fn blank_settings_fall_back_to_defaults() {
        let s = RoadmapSettings { provider: Provider::Local, local_url: "  ".into(), local_model: "".into() }.cleaned();
        assert_eq!(s, RoadmapSettings::default());
        let saved: RoadmapSettings = serde_json::from_str(r#"{"provider":"cloud"}"#).unwrap();
        assert_eq!(saved.provider, Provider::Cloud);
        assert_eq!(saved.local_model, DEFAULT_LOCAL_MODEL);
    }
}
