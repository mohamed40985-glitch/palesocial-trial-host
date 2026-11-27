ALTER TABLE table_players ADD COLUMN IF NOT EXISTS can_chat BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS table_invites (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 table_id UUID NOT NULL REFERENCES tables_game(id) ON DELETE CASCADE,
 inviter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 invitee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 responded_at TIMESTAMPTZ,
 UNIQUE(table_id,invitee_id)
);
