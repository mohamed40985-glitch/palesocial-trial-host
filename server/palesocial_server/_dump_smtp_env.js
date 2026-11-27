require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const { pool } = require('./src/db');
(async () => {
  const q = await pool.query("SELECT key,value FROM platform_settings WHERE key LIKE 'smtp.%' ORDER BY key");
  const lines = [];
  for (const r of q.rows) {
    const envKey = 'SMTP_' + r.key.slice(5).toUpperCase();
    const val = typeof r.value === 'string' ? r.value : (r.value && r.value.value);
    lines.push(envKey + '=' + String(val));
  }
  require('fs').writeFileSync(require('path').join(__dirname, '_smtp.env'), lines.join('\n') + '\n', 'utf8');
  console.log('WROTE', lines.length, 'keys:', lines.map(l => l.split('=')[0]).join(', '));
  await pool.end();
})();
