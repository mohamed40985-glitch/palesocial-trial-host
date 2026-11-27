-- STAGING ONLY. Never run this script on production.
-- Supply all values at execution time; no credentials are stored in this archive.
-- Example: psql "$DATABASE_URL" -v demo_username='...' -v demo_email='...' -v demo_password='...' -f db/seed_staging_demo.sql
\if :{?demo_password}
\if :{?demo_username}
\if :{?demo_email}
INSERT INTO users(email,username,password_hash,email_verified_at,status)
VALUES (:'demo_email',:'demo_username',crypt(:'demo_password',gen_salt('bf',12)),now(),'active')
ON CONFLICT (username) DO UPDATE SET
  email=EXCLUDED.email,
  password_hash=EXCLUDED.password_hash,
  email_verified_at=COALESCE(users.email_verified_at,now()),
  status='active',updated_at=now();
INSERT INTO user_roles(user_id,role_id)
SELECT u.id,r.id FROM users u CROSS JOIN roles r
WHERE u.username=:'demo_username' AND r.name='player'
ON CONFLICT DO NOTHING;
\else
\echo 'ERROR: pass -v demo_email=...'
\quit
\endif
\else
\echo 'ERROR: pass -v demo_username=...'
\quit
\endif
\else
\echo 'ERROR: pass -v demo_password=...'
\quit
\endif
