-- Marginalia PostgreSQL Schema (Neon Serverless / PostgreSQL 15+)
-- Stores public shareable passage cards and margin annotations (/p/<id>).

CREATE TABLE IF NOT EXISTS shared_passages (
  id VARCHAR(16) PRIMARY KEY,
  book_id VARCHAR(64) NOT NULL,
  book_title VARCHAR(180) NOT NULL,
  author VARCHAR(140) NOT NULL DEFAULT '',
  chapter_index INTEGER NOT NULL CHECK (chapter_index >= 0),
  chapter_title VARCHAR(180) NOT NULL,
  paragraph_id VARCHAR(64) NOT NULL DEFAULT '',
  quote TEXT NOT NULL CHECK (char_length(quote) BETWEEN 1 AND 2400),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 1000),
  cover VARCHAR(24) NOT NULL DEFAULT 'oxblood',
  theme VARCHAR(24) NOT NULL DEFAULT 'edition',
  views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shared_passages_book_created
  ON shared_passages (book_id, created_at DESC);

CREATE TABLE IF NOT EXISTS passage_rate_limits (
  bucket_key VARCHAR(96) PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_passage_rate_limits_window
  ON passage_rate_limits (window_start);
