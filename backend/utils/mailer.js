
import nodemailer from 'nodemailer';

export function createTransportFromEnv() {
  const {
    SMTP_HOST='smtp.gmail.com',
    SMTP_PORT='465',
    SMTP_SECURE='true',
    SMTP_USER,
    SMTP_PASS,
    EMAIL_FROM
  } = process.env;

  if (!SMTP_USER || !SMTP_PASS) {
    console.warn('[mailer] SMTP creds missing; emails will be skipped.');
    return null;
  }
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: SMTP_SECURE === 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
  return transport;
}

export async function sendEmail({ to, subject, html, text }) {
  const transport = createTransportFromEnv();
  if (!transport) return { ok:false, message:'SMTP not configured' };
  const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
  const info = await transport.sendMail({ from, to, subject, text, html });
  return { ok:true, id: info.messageId };
}
