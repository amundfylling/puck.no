-- Puck Awards nominations from the public /puck-awards/ page. One row per
-- submitted category; rows sharing submission_id came from the same form.
-- Nominations are private: only the password-protected results page reads
-- them. The public page only ever sees a COUNT per category. The nominator's
-- name is optional and no contact details or IP addresses are stored.
CREATE TABLE IF NOT EXISTS award_nominations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  award_year INTEGER NOT NULL CHECK (award_year >= 2000 AND award_year <= 2100),
  category TEXT NOT NULL CHECK (length(category) BETWEEN 1 AND 40),
  nominee TEXT NOT NULL CHECK (length(nominee) BETWEEN 1 AND 120),
  reason TEXT CHECK (reason IS NULL OR length(reason) <= 2000),
  nominator TEXT CHECK (nominator IS NULL OR length(nominator) <= 120),
  submission_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_award_nominations_year_category
  ON award_nominations (award_year, category);

-- Open/closed switch per award year, flipped from the results page. When no
-- row exists the "open" default in src/data/puck-awards.json applies.
CREATE TABLE IF NOT EXISTS award_settings (
  award_year INTEGER PRIMARY KEY CHECK (award_year >= 2000 AND award_year <= 2100),
  open INTEGER NOT NULL CHECK (open IN (0, 1)),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Fixed-window rate-limit counters. bucket = "<kind>:<window>:<hashed IP>";
-- the IP is HMAC-hashed with a server secret and never stored in clear text.
-- Old windows are pruned opportunistically by the API.
CREATE TABLE IF NOT EXISTS award_rate_limits (
  bucket TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);

CREATE INDEX IF NOT EXISTS idx_award_rate_limits_window
  ON award_rate_limits (window_start);
