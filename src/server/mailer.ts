import nodemailer from "nodemailer";

export interface Mail { to: string; subject: string; text: string; headers?: Record<string, string> }
export interface Mailer { send(m: Mail): Promise<void> }

/** Email is off unless the server has been given SMTP details. Nothing here logs addresses, bodies or the SMTP URL. */
export function emailConfigured(env: NodeJS.ProcessEnv = process.env) { return Boolean(env.EMAIL_SMTP_URL && env.EMAIL_FROM && env.APP_URL && env.CRON_SECRET); }

export function smtpMailer(env: NodeJS.ProcessEnv = process.env): Mailer | null {
  if (!emailConfigured(env)) return null;
  const t = nodemailer.createTransport(env.EMAIL_SMTP_URL!);
  return { send: async (m) => { await t.sendMail({ from: env.EMAIL_FROM, to: m.to, subject: m.subject, text: m.text, headers: m.headers }); } };
}
