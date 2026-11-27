-- Migration 010: durable delivery/read receipts for private and group chat messages
CREATE TABLE IF NOT EXISTS message_receipts (
  message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','delivered','read')),
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(message_id,user_id)
);
CREATE INDEX IF NOT EXISTS message_receipts_unread_idx ON message_receipts(user_id,status,updated_at);
CREATE INDEX IF NOT EXISTS chat_messages_private_unread_idx ON chat_messages(recipient_id,created_at DESC) WHERE scope='private';
