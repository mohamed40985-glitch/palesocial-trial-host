ALTER TABLE table_players ADD COLUMN IF NOT EXISTS bot_voice TEXT;
UPDATE table_players SET display_name = 'رفيق ' || seat::text WHERE is_bot = true AND (display_name IS NULL OR btrim(display_name) = '');
CREATE UNIQUE INDEX IF NOT EXISTS table_players_bot_name_unique
  ON table_players(table_id, lower(display_name)) WHERE is_bot = true;
