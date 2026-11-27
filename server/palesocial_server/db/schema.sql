CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT UNIQUE NOT NULL,
 username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned','deleted')),
 email_verified_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), password_reset_hash TEXT, password_reset_expires TIMESTAMPTZ,
 send_block_until TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS roles (id BIGSERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS permissions (id BIGSERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS user_roles (user_id UUID REFERENCES users(id) ON DELETE CASCADE, role_id BIGINT REFERENCES roles(id) ON DELETE CASCADE, PRIMARY KEY(user_id,role_id));
CREATE TABLE IF NOT EXISTS role_permissions (role_id BIGINT REFERENCES roles(id) ON DELETE CASCADE, permission_id BIGINT REFERENCES permissions(id) ON DELETE CASCADE, PRIMARY KEY(role_id,permission_id));
CREATE TABLE IF NOT EXISTS tables_game (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), game_key TEXT NOT NULL, owner_id UUID REFERENCES users(id), visibility TEXT NOT NULL DEFAULT 'public', invite_code TEXT UNIQUE, status TEXT NOT NULL DEFAULT 'waiting', state JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS table_players (table_id UUID REFERENCES tables_game(id) ON DELETE CASCADE, user_id UUID REFERENCES users(id) ON DELETE CASCADE, seat INTEGER NOT NULL, team INTEGER, is_bot BOOLEAN NOT NULL DEFAULT false, joined_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(table_id,seat));
CREATE TABLE IF NOT EXISTS chat_messages (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), scope TEXT NOT NULL CHECK(scope IN ('public','table','private')), table_id UUID REFERENCES tables_game(id) ON DELETE CASCADE, sender_id UUID REFERENCES users(id), recipient_id UUID REFERENCES users(id), body TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS moderation_cases (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), message_id UUID REFERENCES chat_messages(id) ON DELETE SET NULL, sender_id UUID REFERENCES users(id), target_label TEXT, message_copy TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','dismissed')), auto_block_until TIMESTAMPTZ, reviewed_by UUID REFERENCES users(id), reviewed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS password_reset_tokens (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS audit_log (id BIGSERIAL PRIMARY KEY, actor_id UUID REFERENCES users(id), action TEXT NOT NULL, target_user_id UUID REFERENCES users(id), details JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
INSERT INTO roles(name) VALUES ('player'),('developer') ON CONFLICT DO NOTHING;
INSERT INTO permissions(name) VALUES ('users.read'),('users.create'),('users.delete'),('users.ban'),('users.reset_password'),('roles.manage'),('games.manage'),('tables.manage'),('moderation.review'),('moderation.manage'),('platform.settings') ON CONFLICT DO NOTHING;
