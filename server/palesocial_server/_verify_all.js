/* One-off verification: SMTP from DB, developer account, and settings. */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const { pool } = require('./src/db');
const nodemailer = require('nodemailer');

(async () => {
  try {
    const q = await pool.query("SELECT key,value FROM platform_settings WHERE key LIKE 'smtp.%' ORDER BY key");
    const cfg = {};
    for (const r of q.rows) {
      const envKey = 'SMTP_' + r.key.slice(5).toUpperCase();
      const val = typeof r.value === 'string' ? r.value : (r.value && r.value.value);
      cfg[envKey] = String(val);
    }
    console.log('SMTP_FROM_DB:', Object.keys(cfg).join(', '));
    console.log('SMTP_HOST:', cfg.SMTP_HOST, 'SMTP_USER:', cfg.SMTP_USER, 'PASS_LEN:', (cfg.SMTP_PASS || '').length);

    const tx = nodemailer.createTransport({ host: cfg.SMTP_HOST, port: Number(cfg.SMTP_PORT || 587), secure: Number(cfg.SMTP_PORT) === 465, auth: { user: cfg.SMTP_USER, pass: cfg.SMTP_PASS } });
    const sent = await tx.sendMail({ from: cfg.SMTP_FROM, to: cfg.SMTP_USER, subject: 'Palesocial verify DB SMTP', text: 'SMTP works from database settings.' });
    console.log('SENT_OK:', sent.messageId);

    const dev = await pool.query("SELECT u.id,u.username,u.email,u.status,u.email_verified_at,COALESCE(array_agg(r.name),'{}') roles FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id WHERE u.email='mohamed40985@gmail.com' GROUP BY u.id");
    console.log('DEVELOPER:', JSON.stringify(dev.rows));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
