-- Restore the public platform brand after the accidental ABK/Quran label.
-- Safe to run repeatedly; it only rewrites the legacy stored brand value.
UPDATE platform_settings
SET value = '{"name":"Palesocial","welcome":"أهلًا بك في منصة Palesocial"}'::jsonb,
    updated_at = now()
WHERE key = 'brand'
  AND (value->>'name' ~ 'القرآن|الكريم' OR value->>'welcome' ~ 'القرآن|الكريم');
