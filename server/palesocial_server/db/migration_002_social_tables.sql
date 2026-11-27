-- Migration 002: social, groups, presence, and server-owned table state
ALTER TABLE users ADD COLUMN IF NOT EXISTS hide_from_search BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS group_id UUID;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_kind TEXT;
CREATE TABLE IF NOT EXISTS friendships (
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(requester_id,addressee_id),
  CHECK(requester_id <> addressee_id)
);
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(blocker_id,blocked_id), CHECK(blocker_id <> blocked_id)
);
CREATE TABLE IF NOT EXISTS chat_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id),
  name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 60),
  visibility TEXT NOT NULL CHECK(visibility IN ('public','private')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chat_messages_group_fk') THEN ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_group_fk FOREIGN KEY(group_id) REFERENCES chat_groups(id) ON DELETE CASCADE; END IF; END $$;
CREATE TABLE IF NOT EXISTS group_members (
  group_id UUID NOT NULL REFERENCES chat_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('owner','admin','member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(group_id,user_id)
);
CREATE TABLE IF NOT EXISTS message_audio (
  message_id UUID PRIMARY KEY REFERENCES chat_messages(id) ON DELETE CASCADE,
  mime_type TEXT NOT NULL,
  data BYTEA NOT NULL,
  byte_length INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS user_presence (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  online BOOLEAN NOT NULL DEFAULT false,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_private_idx ON chat_messages(sender_id,recipient_id,created_at);
CREATE INDEX IF NOT EXISTS chat_messages_group_idx ON chat_messages(group_id,created_at);
CREATE INDEX IF NOT EXISTS users_search_idx ON users USING gin(to_tsvector('simple',username));
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_scope_check;
ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_scope_check CHECK(scope IN ('public','table','private','group'));
