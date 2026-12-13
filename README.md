# Woodshed Strings

A desktop practice tutor for string players, built with Tauri, React and TypeScript. It covers four practice paths (Rhythm Guitar, Lead Guitar, Bass Guitar and Ukulele), a tab library with play-along, a tuner, and a timed Chord Changes drill. Rhythm, Lead and Bass also have genre sections (blues, rock, metal, punk, funk, reggae and ska, country, jazz). Press `?` on the Home screen to see every feature and keyboard shortcut.

## Video tutorials

The genre skills in Rhythm, Lead and Bass, the Lead sweep picking and rep builder skills, and every Ukulele skill have a **Tutorial** section on their setup screen. It picks a helpful YouTube video for the skill and shows two alternatives.

### How a video is picked

YouTube no longer shares dislike counts, so each video is scored on what the API still provides:

1. **Views**, on a log scale so a 10M-view video doesn't automatically beat a 200k-view one.
2. **Like rate** (likes per view). Small videos are pulled toward a typical rate, so a handful of likes on a few views can't win on a lucky ratio.
3. **Comments.** For the top 5 candidates, 50 of the most relevant comments are read. Comments like "this finally clicked" count for a video and comments like "my wrist hurts" or "didn't work" count against it. Comments with more likes count for more, and phrases like "doesn't hurt" are treated as praise.

Shorts (under 2 minutes), videos over an hour and videos under 1,000 views are skipped. The ranking logic and its tests are in `src-tauri/src/tutorials.rs`.

Picks are cached in the `skill_tutorials` table for 14 days. The **Refresh** button searches again.

### Watching in the app

**Watch** plays the video in its own window, which closes when the app closes. **Open on YouTube** opens it in your browser instead. So do links inside the player, such as the title, the channel and up-next videos. Videos whose uploader blocks embedding always open in the browser.

The player can't be an iframe in the main window. YouTube's embed refuses to play (Error 153) without an http(s) Referer, and release builds serve the app from `tauri://localhost`, which doesn't send one. So the player window loads a small page with the base URL `https://com.woodshed.strings/`, built from the app identifier. This is how YouTube asks native apps to identify themselves. It works through WebKitGTK's `load_html`, so for now in-app playback is Linux-only; other platforms open the browser. The logic is in `src-tauri/src/player.rs`.

### Setup

Video picking needs a YouTube Data API key:

1. In [Google Cloud Console](https://console.cloud.google.com/), enable **YouTube Data API v3** and create an API key.
2. Add it to `src-tauri/.env` (this file is ignored by git):

   ```
   YOUTUBE_API_KEY=your-key
   ```

3. Restart `npm run tauri dev`, since the key is read at startup.

Without a key, the Tutorial section shows a **Search YouTube** button instead.

Each new pick uses about 106 of the 10,000 free daily quota units. A skill's video is only picked when you open it, but picking for all 46 skills that have a tutorial would cost about 4,900.

### Adding a tutorial to another skill

Give the skill a `tutorial_query` in its `config` in a new migration. The Tutorial section appears on any skill that has one:

```sql
UPDATE skills
SET config = config || '{"tutorial_query": "barre chord tutorial"}'::jsonb
WHERE id = 'rhythm.barre_chords';
```

## Song Roadmap

Type the song you want to play and pick an instrument. The app compares what the song needs with your practice so far. Then it either says you're ready, or lists easier songs to learn first and explains why each one helps. It also links the skills that cover what's missing. Open it from the Home screen or press `R`.

### How it works

1. The app collects your practice record for that instrument: reps, sessions, best tempo and how your last session felt for each skill, plus your play-along accuracy for guitar, bass and ukulele.
2. If `TAVILY_API_KEY` is set, it runs one basic Tavily web search for the song, which costs 1 credit. Only the song name and instrument are sent to Tavily.
3. A model on your computer gets the practice record and the search results, and answers in a fixed JSON shape. The app then checks the answer: it links only skills that exist, drops repeated suggestions and never suggests the target song as a step toward itself.

The prompt is kept under about 2,500 tokens, so it fits in Ollama's default 4k context with room for the answer. The logic and its tests are in `src-tauri/src/roadmap.rs`.

### Setup

1. Install [Ollama](https://ollama.com), then run `ollama pull qwen3:8b`. That's a 5 GB download and needs about 6 GB of free memory. On a machine with less memory, `qwen3:4b` needs about 3 GB, but it's more likely to suggest songs that don't exist. With a graphics card an answer takes seconds; on a CPU alone it can take a few minutes.
2. Optional: add a [Tavily](https://tavily.com) key to `src-tauri/.env` and restart:

   ```
   TAVILY_API_KEY=tvly-your-key
   ```

   Without a key, the model works from memory. That's fine for famous songs and less reliable for others.
3. To use another model or server, open **Model settings** on the Song Roadmap screen. Any server with an OpenAI-compatible API works, such as LM Studio (`http://localhost:1234/v1`) or llama.cpp's `llama-server`.

The app's own memory and CPU use don't change, because the model runs inside Ollama, not in the app. Nothing is loaded until you build a roadmap.

### Woodshed Cloud (server not built yet)

Cloud mode is for people who can't run a model locally. The app side is done; the server isn't. Setting `WOODSHED_CLOUD_URL` in `src-tauri/.env` turns on the **Woodshed Cloud** option in Model settings. The app then sends a `POST` to `{WOODSHED_CLOUD_URL}/v1/roadmap` with:

```json
{
  "song": "Wonderwall - Oasis",
  "ability": {
    "path": "rhythm",
    "instrument": "Rhythm Guitar",
    "experience": "Less than a year",
    "notes": "I can play Horse with No Name",
    "practice_minutes": 95,
    "skills": [{ "id": "rhythm.open_chords_basic", "category": "Chords", "name": "Open Chords (Basic)", "covers": ["E", "A", "D"], "reps": 150, "mastery_reps": 200, "sessions": 3, "best_tempo": 90, "last_difficulty": "just_right", "last_practiced_at": "2026-11-01T18:00:00Z" }],
    "played_songs": [{ "title": "Horse with No Name", "artist": "America", "runs": 4, "completed": true, "best_accuracy": 0.87 }]
  }
}
```

The server should answer with `{ "plan": {...}, "sources": [{ "title": "...", "url": "..." }], "model": "..." }`. `plan` has the same shape the local model is asked for; see `plan_schema` in `src-tauri/src/roadmap.rs`. Unlike local mode, cloud mode sends the practice record off the machine, and the settings screen says so.

## Chord Changes

A Rhythm Guitar drill for switching between chords in time. On its setup screen you pick a tuning (standard, half or whole step down, drop D, open G, open D or DADGAD), the chords it may use, how many to show at once (2 to 6), and a starting level. The drill builds a looping progression from those chords, gives each chord its own color, and plays it to a click with a strum lane that marks every stroke and where to change.

Each rep is one run, marked clean or missed. Clean runs climb 17 levels; two misses in a row step back one. The level reached is kept per profile and tuning. Going up, levels change:

- **Strums between changes:** 8, then 4, 2 and 1.
- **Picking:** quarter-note downstrokes, down-up eighths, down down-up up-down-up, eighth-note downstrokes, then upstrokes only.
- **Tempo:** up to 16 BPM over the starting tempo.
- **The changes themselves:** first chords one small move apart (add or lift a finger, or the same grip one string over, like E to Am), then changes where fingers travel (D to A), then whole new hand shapes (G to C, Am to F).

How far the hand moves is scored from the fingering on each chord diagram: putting down, lifting or moving a finger, how far it travels, barres, and moving the whole grip across a string. The scoring, progression builder and levels are in `src/lib/chordChanges.ts`; chord shapes for each tuning are in `src/lib/tuningChords.ts`, and a test checks that every shape sounds the chord it's named after. A skill can replace the levels with its own `ladder` in its `config`.

## Development

```
npm install
npm run tauri dev   # run the app
npm test            # frontend tests
cd src-tauri && cargo test
```

The app needs Postgres. It connects to a local `woodshed_strings` database by default, owned by a `woodshed` role (see `src-tauri/src/db.rs`):

```
sudo -u postgres createuser -P woodshed   # password: woodshed_dev_local
sudo -u postgres createdb -O woodshed woodshed_strings
```

 To use a different one, set `DATABASE_URL` in `src-tauri/.env`. Migrations run on startup.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)
