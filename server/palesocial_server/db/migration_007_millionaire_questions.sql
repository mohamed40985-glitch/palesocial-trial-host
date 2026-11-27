CREATE TABLE IF NOT EXISTS question_bank (
 id TEXT PRIMARY KEY,
 prompt TEXT NOT NULL UNIQUE,
 options JSONB NOT NULL,
 correct_option_index INTEGER NOT NULL CHECK(correct_option_index BETWEEN 0 AND 3),
 category TEXT NOT NULL DEFAULT 'معلومات عامة',
 language TEXT NOT NULL DEFAULT 'ar',
 source_url TEXT,
 explanation TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL DEFAULT '',
 content_hash TEXT,
 verified_at TEXT,
 fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE question_bank ADD COLUMN IF NOT EXISTS explanation TEXT NOT NULL DEFAULT '';
ALTER TABLE question_bank ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT '';
ALTER TABLE question_bank ADD COLUMN IF NOT EXISTS content_hash TEXT;
ALTER TABLE question_bank ADD COLUMN IF NOT EXISTS verified_at TEXT;
CREATE INDEX IF NOT EXISTS question_bank_fetched_idx ON question_bank(fetched_at DESC);
CREATE TABLE IF NOT EXISTS millionaire_used_questions (
 table_id UUID NOT NULL REFERENCES tables_game(id) ON DELETE CASCADE,
 question_id TEXT NOT NULL REFERENCES question_bank(id) ON DELETE CASCADE,
 used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(table_id,question_id)
);
