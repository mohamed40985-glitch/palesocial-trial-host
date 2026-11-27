const nodemailer = require('nodemailer');
const pass = process.argv[2] || 'Qamar@2612';
const tx = nodemailer.createTransport({
  host: 'smtp.gmail.com', port: 587, secure: false,
  auth: { user: 'mohamed40985@gmail.com', pass },
  connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 15000,
});
(async () => {
  try {
    await tx.verify();
    console.log('AUTH_OK');
    const info = await tx.sendMail({
      from: 'Palesocial Support <mohamed40985@gmail.com>',
      to: 'mohamed40985@gmail.com',
      subject: 'Palesocial SMTP test',
      text: 'If you received this, SMTP works.',
    });
    console.log('SENT_OK', info.messageId);
  } catch (e) {
    console.log('AUTH_FAIL', e.code || '', String(e.message).slice(0, 300));
  }
})();
