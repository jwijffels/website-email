// api/contact.js
// Vercel serverless function that receives contact-form submissions from the
// static Astro site (GitHub Pages) and relays them as an email through
// Proton Mail's SMTP submission service.
//
// Required environment variables (set in Vercel project settings):
//   PROTON_SMTP_USER   - the custom-domain address the SMTP token belongs to
//                         (e.g. info@bnosac.be)
//   PROTON_SMTP_PASS   - the SMTP token generated in Proton Mail
//                         (Settings -> IMAP/SMTP -> SMTP tokens)
//   CONTACT_TO         - address that should receive the messages
//                         (usually the same as PROTON_SMTP_USER)
//   ALLOWED_ORIGIN     - the origin allowed to call this function,
//                         e.g. https://your-username.github.io
//   TURNSTILE_SECRET_KEY - secret key from the Cloudflare Turnstile widget,
//                         used to verify the token sent by the browser

import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: 'smtp.protonmail.ch',
  port: 587,
  secure: false, // STARTTLS, not implicit TLS
  requireTLS: true,
  auth: {
    user: process.env.PROTON_SMTP_USER,
    pass: process.env.PROTON_SMTP_PASS,
  },
});

function setCorsHeaders(res) {
  const origin = process.env.ALLOWED_ORIGIN || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function verifyTurnstile(token, remoteIp) {
  const body = new URLSearchParams();
  body.append('secret', process.env.TURNSTILE_SECRET_KEY);
  body.append('response', token);
  if (remoteIp) body.append('remoteip', remoteIp);

  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  });

  const data = await response.json();
  return data.success === true;
}

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const { name, email, message, turnstileToken } = req.body || {};

  if (!turnstileToken) {
    res.status(400).json({ error: 'Missing verification token' });
    return;
  }

  const remoteIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim();
  const turnstileOk = await verifyTurnstile(turnstileToken, remoteIp);
  if (!turnstileOk) {
    res.status(403).json({ error: 'Verification failed' });
    return;
  }

  if (!name || !email || !message) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Invalid email address' });
    return;
  }

  // Basic length guards against abuse
  if (name.length > 200 || email.length > 200 || message.length > 5000) {
    res.status(400).json({ error: 'Input too long' });
    return;
  }

  try {
    await transporter.sendMail({
      from: `"Website contact form" <${process.env.PROTON_SMTP_USER}>`,
      to: process.env.CONTACT_TO || process.env.PROTON_SMTP_USER,
      replyTo: email,
      subject: `New contact form message from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
      html: `
        <p><strong>Name:</strong> ${escapeHtml(name)}</p>
        <p><strong>Email:</strong> ${escapeHtml(email)}</p>
        <p><strong>Message:</strong></p>
        <p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
      `,
    });

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Failed to send email via Proton SMTP:', err);
    res.status(502).json({ error: 'Failed to send email' });
  }
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
