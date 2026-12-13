-- Sweep picking for Lead Guitar, in two halves, plus short loops for building
-- reps on solos and riffs.
--   * sweep_picker (src/generators/sweepPicker.ts) writes a sweep arpeggio
--     out as tab. A pool item is a shape (MIN3...MAJ6, the number is how many
--     strings it crosses) or a motion (UP, DOWN, ROUND...), and the other
--     half comes from `shapes` or `motions`. The root is drawn from `roots`.
--     - Sweep Picking Motion drills the picking hand: one root, a few shapes,
--       a different stroke each rep, with the pick strokes spelled out.
--     - Sweep Neck Shapes drills the fretting hand: the same round trip on
--       every shape, moved to a new root each rep.
--   * Rep Builders are short cells to loop until they're automatic: sweep
--     bursts (sweep_picker again), pentatonic licks and riffs (line_picker).
--     Solo Lick Reps sets `root_string: 0`, so licks sit in minor pentatonic
--     box 1 with the index finger on the root on the low E string.

INSERT INTO skills (id, path, category, name, description, generator_type, config, mastery_reps, sort_order) VALUES

('lead.sweep_picking_motion', 'lead', 'Sweep Picking', 'Sweep Picking Motion',
 'The picking hand half of sweeping. The arpeggio stays in A, and each rep is a different stroke drill with the pick strokes written out. One note per string, never two ringing together: let the pick fall through the strings instead of picking each one.',
 'sweep_picker',
 '{"pool": ["UP","DOWN","ROUND","TWICE"], "default_selected": ["UP","DOWN"], "pool_label": "Motions", "tempo_label": "Click tempo",
   "shapes": ["MIN3","MAJ3","MIN5"], "roots": ["A"], "show_strokes": true,
   "tutorial_query": "sweep picking technique lesson picking hand",
   "default_bpm": 50, "min_bpm": 30, "max_bpm": 160, "default_sets": 3, "default_reps": 6}'::jsonb,
 300, 40),

('lead.sweep_neck_shapes', 'lead', 'Sweep Picking', 'Sweep Neck Shapes',
 'The fretting hand half of sweeping. Minor and major arpeggio shapes across three to six strings, each rep moved to a new root, so you learn where every shape sits on the neck. Find the root on the tab before you play.',
 'sweep_picker',
 '{"pool": ["MIN3","MAJ3","MIN4","MAJ4","MIN5","MAJ5","MIN6","MAJ6"], "default_selected": ["MIN3","MAJ3","MIN5"], "pool_label": "Shapes", "tempo_label": "Click tempo",
   "motions": ["ROUND"], "roots": ["A","C","D","E","G"],
   "tutorial_query": "sweep picking arpeggio shapes guitar lesson",
   "default_bpm": 50, "min_bpm": 30, "max_bpm": 160, "default_sets": 3, "default_reps": 6}'::jsonb,
 320, 50),

('lead.sweep_bursts', 'lead', 'Rep Builders', 'Sweep Bursts',
 'Short sweeps the way they turn up in solos: quick three-string flurries and sweeps that land on a note. Each rep is short, so do lots of them at a tempo you never miss at.',
 'sweep_picker',
 '{"pool": ["TOP3","STAB","LAND","DIVE"], "default_selected": ["TOP3","STAB"], "pool_label": "Bursts", "tempo_label": "Click tempo",
   "shapes": ["MIN3","MAJ3","MIN5","MAJ5"], "roots": ["A","D","E","G"], "show_strokes": true,
   "tutorial_query": "sweep picking licks for solos",
   "default_bpm": 60, "min_bpm": 40, "max_bpm": 180, "default_sets": 4, "default_reps": 8}'::jsonb,
 300, 60),

('lead.solo_lick_reps', 'lead', 'Rep Builders', 'Solo Lick Reps',
 'One-bar licks in minor pentatonic box 1, the shape most players learn first: index finger on the root on the low E string, so A minor sits at the 5th fret. Loop each lick four times without stopping. A rep only counts if all four loops are clean, so keep the click where that happens.',
 'line_picker',
 '{"pool": ["Am","Em","Dm","Gm","Cm"], "default_selected": ["Am","Em"], "pool_label": "Keys", "tempo_label": "Click tempo",
   "instrument": "guitar", "open_strings": false, "root_string": 0,
   "lines": [{"text": "Up four, back down four. Loop it 4 times", "steps": [0, 3, 5, 7, 10, 7, 5, 3]},
             {"text": "Rolling down in threes, ending on the root. Loop it 4 times", "steps": [12, 10, 7, 10, 7, 5, 7, 5, 3, 5, 3, 0]},
             {"text": "Blue note: 4th, b5, 5th, then down to the root. Loop it 4 times", "steps": [5, 6, 7, "-", 3, 0, "-", "-"]},
             {"text": "Octave answer: high root falls, low root replies. Loop it 4 times", "steps": [12, 10, 7, "-", 0, 3, 0, "-"]},
             {"text": "Climb to the octave and hold it for two beats. Loop it 4 times", "steps": [0, 3, 5, 7, 10, 12, "-", "-"]}],
   "tutorial_query": "minor pentatonic licks to practice",
   "default_bpm": 70, "min_bpm": 40, "max_bpm": 180, "default_sets": 4, "default_reps": 8}'::jsonb,
 300, 70),

('lead.riff_reps', 'lead', 'Rep Builders', 'Riff Reps',
 'One-bar riff cells on a low root, looped four times without a gap. Keep the picking hand moving through rests and mutes so the groove never stops.',
 'line_picker',
 '{"pool": ["E","A","D","G"], "default_selected": ["E","A"], "pool_label": "Roots", "tempo_label": "Click tempo",
   "instrument": "guitar",
   "lines": [{"text": "Pedal riff: back to the root between every note. Loop it 4 times", "steps": [0, 3, 0, 5, 0, 6, 0, 5]},
             {"text": "Root then two muted scratches, 3 + 3 + 2. Accent the fretted notes. Loop it 4 times", "steps": [0, "x", "x", 0, "x", "x", 0, "x"]},
             {"text": "Chromatic creep with a scratch after each note. Loop it 4 times", "steps": [0, "x", 1, "x", 2, "x", 3, "x"]},
             {"text": "Root, b7 and octave hook. Loop it 4 times", "steps": [0, "-", 10, 12, "-", 10, 7, "-"]},
             {"text": "Minor riff that dips below the root and back. Loop it 4 times", "steps": [0, 3, 7, 3, 0, -2, 0, "-"]}],
   "tutorial_query": "guitar riff exercises palm muting tight picking",
   "default_bpm": 90, "min_bpm": 50, "max_bpm": 200, "default_sets": 4, "default_reps": 8}'::jsonb,
 280, 80);
