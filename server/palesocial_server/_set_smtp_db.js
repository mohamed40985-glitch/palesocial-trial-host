/* One-off: store SMTP settings in platform_settings so the server can read them at boot. */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const { pool } = require('./src/db');

const settings = {
  'smtp.host': { value: 'smtp.gmail.com' },
  'smtp.port': { value: 587 },
  'smtp.user': { value: 'mohamed40985@gmail.com' },
  'smtp.from': { value: 'Palesocial Support <mohamed40985@gmail.com>' },
  'smtp.pass': { value: process.env.SMTP_PASS || '' },
};

(async () => {
  try {
    for (const [key, value] of Object.entries(settings)) {
      await pool.query(
        `INSERT INTO platform_settings(key,value) VALUES($1,$2::jsonb)
         ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
        [key, JSON.stringify(value)]
      );
    }
    const q = await pool.query("SELECT key FROM platform_settings WHERE key LIKE 'smtp.%' ORDER BY key");
    console.log('STORED', q.rows.map(r => r.key).join(', '));
  } catch (e) {
    console.error('FAILED', e.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
