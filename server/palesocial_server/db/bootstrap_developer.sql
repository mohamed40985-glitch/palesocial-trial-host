-- Run only after the developer email has been verified by the account owner.
INSERT INTO user_roles(user_id, role_id)
SELECT u.id, r.id FROM users u CROSS JOIN roles r
WHERE lower(u.email)=lower('mohamed40985@gmail.com') AND r.name='developer'
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.name='developer'
ON CONFLICT DO NOTHING;
