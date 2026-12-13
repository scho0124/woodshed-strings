use crate::roadmap::{
    self, Ability, CloudRequest, PlayedSong, Provider, Roadmap, RoadmapSettings, SkillProgress, Source,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use tauri::ipc::Channel;
use tauri::State;
use uuid::Uuid;

const MAX_SONG_CHARS: usize = 200;
const MAX_NOTES_CHARS: usize = 500;
const MAX_COVERS: usize = 12;

/// Settings plus what the app can do with them right now.
#[derive(Debug, Serialize)]
pub struct RoadmapStatus {
    pub settings: RoadmapSettings,
    /// TAVILY_API_KEY is set, so local roadmaps get web research.
    pub has_search_key: bool,
    /// WOODSHED_CLOUD_URL is set. Always false until the server exists.
    pub cloud_available: bool,
}

#[derive(Debug, Deserialize)]
pub struct RoadmapInput {
    pub profile_id: Uuid,
    pub song: String,
    pub path: String,
    pub experience: Option<String>,
    #[serde(default)]
    pub notes: String,
}

/// Progress updates while a roadmap is being made, which can take a minute.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "stage", rename_all = "snake_case")]
pub enum RoadmapStage {
    Researching,
    Asking { by: String },
}

async fn load_settings(pool: &PgPool) -> Result<RoadmapSettings, String> {
    let value: Option<serde_json::Value> =
        sqlx::query_scalar("SELECT value FROM app_settings WHERE key = 'roadmap'")
            .fetch_optional(pool)
            .await
            .map_err(|e| e.to_string())?;
    Ok(value.and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default())
}

fn status(settings: RoadmapSettings) -> RoadmapStatus {
    RoadmapStatus {
        settings,
        has_search_key: roadmap::search_key().is_some(),
        cloud_available: roadmap::cloud_url().is_some(),
    }
}

#[tauri::command]
pub async fn get_roadmap_settings(pool: State<'_, PgPool>) -> Result<RoadmapStatus, String> {
    Ok(status(load_settings(pool.inner()).await?))
}

#[tauri::command]
pub async fn set_roadmap_settings(
    pool: State<'_, PgPool>,
    settings: RoadmapSettings,
) -> Result<RoadmapStatus, String> {
    let settings = settings.cleaned();
    sqlx::query(
        "INSERT INTO app_settings (key, value) VALUES ('roadmap', $1)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
    )
    .bind(serde_json::to_value(&settings).map_err(|e| e.to_string())?)
    .execute(pool.inner())
    .await
    .map_err(|e| e.to_string())?;
    Ok(status(settings))
}

#[tauri::command]
pub async fn list_local_models(url: String) -> Result<Vec<String>, String> {
    roadmap::list_models(&url).await
}

#[derive(sqlx::FromRow)]
struct SkillRow {
    id: String,
    category: String,
    name: String,
    config: serde_json::Value,
    mastery_reps: i32,
    reps: i64,
    sessions: i64,
    best_tempo: Option<i32>,
    last_practiced_at: Option<DateTime<Utc>>,
    last_difficulty: Option<String>,
}

#[derive(sqlx::FromRow)]
struct PlayedRow {
    title: String,
    artist: String,
    runs: i64,
    completed: bool,
    best_accuracy: Option<f64>,
}

fn clip(s: &str, max: usize) -> String {
    s.trim().chars().take(max).collect()
}

async fn load_ability(pool: &PgPool, input: &RoadmapInput, instrument: &str) -> Result<Ability, String> {
    let rows = sqlx::query_as::<_, SkillRow>(
        "SELECT
            s.id, s.category, s.name, s.config, s.mastery_reps,
            COALESCE(SUM(sess.reps_completed), 0)::BIGINT AS reps,
            COUNT(sess.id) AS sessions,
            MAX(sess.tempo_end) AS best_tempo,
            MAX(sess.ended_at) AS last_practiced_at,
            (SELECT f.difficulty FROM feedback f
               JOIN sessions s2 ON s2.id = f.session_id
              WHERE s2.skill_id = s.id AND s2.profile_id = $1
              ORDER BY s2.started_at DESC LIMIT 1) AS last_difficulty
        FROM skills s
        LEFT JOIN sessions sess
            ON sess.skill_id = s.id AND sess.profile_id = $1 AND sess.ended_at IS NOT NULL
        WHERE s.path::text = $2
        GROUP BY s.id
        ORDER BY s.sort_order",
    )
    .bind(input.profile_id)
    .bind(&input.path)
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())?;

    let skills = rows
        .into_iter()
        .map(|r| SkillProgress {
            covers: r.config["pool"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|v| v.as_str().map(str::to_string))
                .take(MAX_COVERS)
                .collect(),
            id: r.id,
            category: r.category,
            name: r.name,
            reps: r.reps,
            mastery_reps: r.mastery_reps,
            sessions: r.sessions,
            best_tempo: r.best_tempo,
            last_difficulty: r.last_difficulty,
            last_practiced_at: r.last_practiced_at,
        })
        .collect();

    let practice_seconds: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (sess.ended_at - sess.started_at)))::BIGINT, 0)
         FROM sessions sess JOIN skills s ON s.id = sess.skill_id
         WHERE sess.profile_id = $1 AND sess.ended_at IS NOT NULL AND s.path::text = $2",
    )
    .bind(input.profile_id)
    .bind(&input.path)
    .fetch_one(pool)
    .await
    .map_err(|e| e.to_string())?;

    // Tabs aren't tagged by instrument, so this is everything played along to.
    let played_songs = if roadmap::uses_tabs(&input.path) {
        sqlx::query_as::<_, PlayedRow>(
            "SELECT t.title, t.artist, COUNT(*) AS runs, BOOL_OR(r.completed) AS completed,
                    MAX(r.first_try_hits::float8 / NULLIF(r.notes_played, 0)) AS best_accuracy
             FROM playalong_runs r JOIN tabs t ON t.id = r.tab_id
             WHERE r.profile_id = $1
             GROUP BY t.id, t.title, t.artist
             ORDER BY MAX(r.started_at) DESC
             LIMIT 8",
        )
        .bind(input.profile_id)
        .fetch_all(pool)
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(|r| PlayedSong {
            title: r.title,
            artist: r.artist,
            runs: r.runs,
            completed: r.completed,
            best_accuracy: r.best_accuracy,
        })
        .collect()
    } else {
        Vec::new()
    };

    Ok(Ability {
        path: input.path.clone(),
        instrument: instrument.to_string(),
        experience: input.experience.as_deref().map(|e| clip(e, 40)).filter(|e| !e.is_empty()),
        notes: clip(&input.notes, MAX_NOTES_CHARS),
        practice_minutes: practice_seconds / 60,
        skills,
        played_songs,
    })
}

/// Decides whether the player is ready for `input.song` and, if not, which songs
/// to learn first. See `crate::roadmap` for how.
#[tauri::command]
pub async fn plan_song_roadmap(
    pool: State<'_, PgPool>,
    input: RoadmapInput,
    on_stage: Channel<RoadmapStage>,
) -> Result<Roadmap, String> {
    let pool = pool.inner();
    let song = clip(&input.song, MAX_SONG_CHARS);
    if song.is_empty() {
        return Err("Type the song you want to play.".into());
    }
    let settings = load_settings(pool).await?;
    let ability = load_ability(pool, &input, &roadmap::instrument_label(&input.path)).await?;
    if ability.skills.is_empty() {
        return Err(format!("Woodshed has no \"{}\" path.", input.path));
    }
    // Progress updates are nice to have; a closed window shouldn't fail the request.
    let stage = |s: RoadmapStage| {
        let _ = on_stage.send(s);
    };

    match settings.provider {
        Provider::Cloud => {
            let base = roadmap::cloud_url().ok_or(
                "Woodshed Cloud isn't available yet. Switch to a local model in roadmap settings.",
            )?;
            stage(RoadmapStage::Asking { by: "Woodshed Cloud".into() });
            let answer = roadmap::ask_cloud(&base, &CloudRequest { song: &song, ability: &ability }).await?;
            let plan = roadmap::clean_plan(answer.plan, &song, &ability.skills)?;
            Ok(Roadmap {
                researched: !answer.sources.is_empty(),
                research_error: None,
                sources: answer.sources,
                generated_by: match answer.model.trim() {
                    "" => "Woodshed Cloud".to_string(),
                    m => format!("{m} on Woodshed Cloud"),
                },
                plan,
                generated_at: Utc::now(),
            })
        }
        Provider::Local => {
            let (research, research_error) = match roadmap::search_key() {
                Some(key) => {
                    stage(RoadmapStage::Researching);
                    match roadmap::research_song(&song, &input.path, &key).await {
                        Ok(results) => (results, None),
                        Err(e) => (Vec::new(), Some(e)),
                    }
                }
                None => (Vec::new(), None),
            };
            stage(RoadmapStage::Asking { by: settings.local_model.clone() });
            let skill_ids: Vec<String> = ability.skills.iter().map(|s| s.id.clone()).collect();
            let reply = roadmap::ask_local(
                &settings.local_url,
                &settings.local_model,
                &roadmap::system_prompt_for(&settings.local_model),
                &roadmap::user_prompt(&song, &ability, &research),
                &roadmap::plan_schema(&skill_ids),
            )
            .await?;
            let plan = roadmap::parse_reply(&reply, &song, &ability.skills)?;
            Ok(Roadmap {
                plan,
                researched: !research.is_empty(),
                research_error,
                sources: research.into_iter().map(|r| Source { title: r.title, url: r.url }).collect(),
                generated_by: format!("{} (local)", settings.local_model),
                generated_at: Utc::now(),
            })
        }
    }
}
