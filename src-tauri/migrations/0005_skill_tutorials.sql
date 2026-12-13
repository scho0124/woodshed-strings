-- Cached tutorial picks per skill. YouTube's API quota is small, so the app
-- searches once and reuses the result until it's stale or the user refreshes.
CREATE TABLE skill_tutorials (
  skill_id TEXT PRIMARY KEY REFERENCES skills(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  videos JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
