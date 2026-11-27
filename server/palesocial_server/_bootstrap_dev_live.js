/* One-off: provision the developer account on the live Neon database. */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const { pool } = require('./src/db');

const EMAIL = 'mohamed40985@gmail.com';
const USERNAME = 'محمد';
const PASSWORD = 'Qamar@2612';

(async () => {
  try {
    const hash = await bcrypt.hash(PASSWORD, 12);
    let q = await pool.query('SELECT id, username, email, email_verified_at, status FROM users WHERE lower(email)=lower($1)', [EMAIL]);
    let user;
    if (!q.rowCount) {
      user = (await pool.query(
        "INSERT INTO users(email, username, password_hash, status, email_verified_at) VALUES($1,$2,$3,'active',now()) RETURNING id,username,email,email_verified_at,status",
        [EMAIL, USERNAME, hash]
      )).rows[0];
      console.log('CREATED user', user.id);
    } else {
      user = q.rows[0];
      await pool.query('UPDATE users SET password_hash=$1, username=$2, status=\'active\', email_verified_at=COALESCE(email_verified_at,now()) WHERE id=$3', [hash, USERNAME, user.id]);
      console.log('UPDATED user', user.id, 'previous username:', user.username);
    }
    await pool.query("INSERT INTO roles(name) VALUES ('player'),('developer') ON CONFLICT DO NOTHING");
    await pool.query("INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE name IN ('player','developer') ON CONFLICT DO NOTHING", [user.id]);
    await pool.query("INSERT INTO role_permissions(role_id, permission_id) SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.name='developer' ON CONFLICT DO NOTHING");
    const verified = await pool.query('SELECT u.id,u.email,u.username,u.status,u.email_verified_at, array_agg(r.name) AS roles FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id WHERE u.id=$1 GROUP BY u.id', [user.id]);
    console.log('FINAL', JSON.stringify(verified.rows[0], null, 2));
    const loginCheck = await bcrypt.compare(PASSWORD, hash);
    console.log('PASSWORD_HASH_MATCH', loginCheck);
  } catch (e) {
    console.error('FAILED', e.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
