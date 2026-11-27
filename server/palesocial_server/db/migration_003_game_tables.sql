ALTER TABLE tables_game ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE tables_game ADD COLUMN IF NOT EXISTS max_players INTEGER NOT NULL DEFAULT 4;
ALTER TABLE tables_game DROP CONSTRAINT IF EXISTS tables_game_max_players_check;
ALTER TABLE tables_game ADD CONSTRAINT tables_game_max_players_check CHECK(max_players BETWEEN 1 AND 20);
ALTER TABLE table_players ADD COLUMN IF NOT EXISTS display_name TEXT;
CREATE TABLE IF NOT EXISTS game_events (
 id BIGSERIAL PRIMARY KEY,
 table_id UUID NOT NULL REFERENCES tables_game(id) ON DELETE CASCADE,
 actor_id UUID REFERENCES users(id),
 version BIGINT NOT NULL,
 event_type TEXT NOT NULL,
 payload JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(table_id,version)
);
CREATE INDEX IF NOT EXISTS tables_game_waiting_idx ON tables_game(status,game_key,created_at);
