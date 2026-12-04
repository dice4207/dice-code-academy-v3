import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import nodemailer from 'nodemailer';

export const verificationLifetime = 30 * 60 * 1000;
export const passwordResetLifetime = 30 * 60 * 1000;

const messages = {
  verification: {
    route: 'verify-email',
    subject: 'Verify your Dice Jones Code Academy email',
    request: 'Open this link to verify your email address for Dice Jones Code Academy.',
    expiry: 'The link expires in 30 minutes. You will enter your Academy password on the site to finish.',
    unsolicited: 'If you did not create an Academy account, you can ignore this email.',
  },
  passwordReset: {
    route: 'reset-password',
    subject: 'Reset your Dice Jones Code Academy password',
    request: 'Open this link to choose a new Academy password.',
    expiry: 'The link expires in 30 minutes and works once.',
    unsolicited: 'If you did not request a password reset, you can ignore this email.',
  },
  passwordChanged: {
    subject: 'Your Dice Jones Code Academy password changed',
    request: 'The password for your Academy account was changed. Earlier sign-ins have ended.',
    unsolicited: 'If you did not make this change, open Dice Jones Code Academy and choose Forgot password to recover your account.',
  },
  signInAlert: {
    subject: 'New sign-in to Dice Jones Code Academy',
    request: 'Someone just signed in to your Academy account.',
    unsolicited: 'If this was not you, open your Academy account, change your password, and review Security activity.',
  },
};

export function accountMailer(publicUrl, env = process.env) {
  const url = new URL(publicUrl);
  const local = ['development', 'test'].includes(env.NODE_ENV);
  if (url.protocol !== 'https:' && !(local && ['localhost', '127.0.0.1'].includes(url.hostname) && url.protocol === 'http:')) {
    return null;
  }

  const sendGridKey = env.SENDGRID_API_KEY?.trim();
  const from = env.ACADEMY_EMAIL_FROM?.trim();
  if (sendGridKey && !from) return null;
  const outbox = !sendGridKey && local && ['localhost', '127.0.0.1'].includes(url.hostname) && env.ACADEMY_EMAIL_OUTBOX;
  if (!sendGridKey && !outbox && (!env.ACADEMY_SMTP_HOST || !from)) return null;
  const port = Number(env.ACADEMY_SMTP_PORT || 587);
  const transport = outbox || sendGridKey ? null : nodemailer.createTransport({
    host: env.ACADEMY_SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: env.ACADEMY_SMTP_USER ? { user: env.ACADEMY_SMTP_USER, pass: env.ACADEMY_SMTP_PASSWORD } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  return async (to, kind, token) => {
    const { route, subject, request, expiry, unsolicited } = messages[kind];
    const link = route ? new URL(url) : null;
    if (link) link.hash = route + '/' + token;
    const text = [request, link?.href, expiry, unsolicited].filter(Boolean).join('\n\n');
    if (sendGridKey) {
      const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + sendGridKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: from, name: 'Dice Jones Code Academy' },
          subject,
          content: [{ type: 'text/plain', value: text }],
          tracking_settings: {
            click_tracking: { enable: false, enable_text: false },
            open_tracking: { enable: false },
          },
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      if (response.status !== 202) throw new Error('SendGrid declined the message (' + response.status + ')');
      return;
    }
    if (outbox) {
      await mkdir(outbox, { recursive: true, mode: 0o700 });
      await writeFile(join(outbox, randomUUID() + '.json'), JSON.stringify({ to, subject, text, link: link?.href }), { mode: 0o600, flag: 'wx' });
      return;
    }
    await transport.sendMail({ from, to, subject, text });
  };
}
