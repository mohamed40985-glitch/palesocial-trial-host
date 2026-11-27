INSERT INTO permissions(name) VALUES ('users.update') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS platform_settings (
 key TEXT PRIMARY KEY,
 value JSONB NOT NULL,
 updated_by UUID REFERENCES users(id),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO platform_settings(key,value) VALUES
 ('brand', '{"name":"Palesocial","welcome":"أهلًا بك في منصة Palesocial"}'::jsonb),
 ('games', '{"labels":{"uno":"أونو","millionaire":"من سيربح المليون","billiards":"البلياردو"},"experimental":true}'::jsonb)
ON CONFLICT(key) DO NOTHING;
