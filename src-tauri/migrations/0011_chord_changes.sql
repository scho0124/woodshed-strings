-- Chord Changes: a timed drill for switching between chords. The player
-- picks a tuning and how many chords to show; the drill builds a looping,
-- color-coded progression and plays it to a click with a strum pattern.
-- Clean runs climb a ladder of levels (src/lib/chordChanges.ts): fewer
-- strums between changes, faster tempos, harder picking (eighth-note
-- downstrokes, upstrokes only), and changes that move the hand further,
-- from adding a finger to a whole new hand shape.
--   * Its own screen (/session/changes), not a prompt generator, so it has
--     no `pool`: chords come from the tuning's shapes (src/lib/tuningChords.ts).
--   * `loops`: times round the progression per run (runs last 16 beats or more).
--   * `ladder` (optional): replaces the default levels, as a list of
--     {"tier", "pattern", "beats", "bpmAdd"}.

INSERT INTO skills (id, path, category, name, description, generator_type, config, mastery_reps, sort_order) VALUES
('rhythm.chord_changes', 'rhythm', 'Chords', 'Chord Changes',
 'Switch between chords in time. Pick a tuning and how many chords to show, then play the color-coded progression to a click. Clean runs level you up: fewer strums before each change, faster tempos, upstrokes, and changes that go from adding a finger to a whole new hand shape.',
 'chord_change_drill',
 '{"default_tuning": "Standard", "default_chords_shown": 4, "loops": 2, "tempo_label": "Starting tempo", "default_bpm": 70, "min_bpm": 40, "max_bpm": 160, "default_sets": 3, "default_reps": 6}'::jsonb,
 240, 5);
