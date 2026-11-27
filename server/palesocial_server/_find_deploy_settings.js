/* One-off: look for any deploy-related settings in the live DB. */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const { pool } = require('./src/db');
(async () => {
  try {
    const q = await pool.query("SELECT key, value FROM platform_settings WHERE key ~* 'ethio|deploy|render|hook|token|webhook' ORDER BY key");
    console.log('DEPLOY_SETTINGS:', JSON.stringify(q.rows));
    const all = await pool.query("SELECT key FROM platform_settings ORDER BY key");
    console.log('ALL_KEYS:', all.rows.map(r => r.key).join(', '));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally { await pool.end(); }
})();
