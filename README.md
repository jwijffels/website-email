# Proton contact form relay

A tiny Vercel serverless function that receives contact-form submissions from
the static Astro site (hosted on GitHub Pages) and sends them as email through
**Proton Mail's SMTP submission** service.

GitHub Pages can only serve static files, so this function lives in its own
small Vercel project. Your Astro site's contact form calls this function's
URL over `fetch()`.

## 1. Proton Mail setup

1. You need a **paid Proton Mail plan with a custom domain address**
   (SMTP submission isn't available on free `@proton.me` addresses).
2. In Proton Mail, go to **Settings → All settings → IMAP/SMTP → SMTP tokens**.
3. Click **Generate token**, pick the custom-domain address to pair it with
   (e.g. `info@abc.be`), and save both the address and the generated
   token — the token is shown only once.

## 2. Deploy this function to Vercel

1. Push this folder to its own GitHub repo (or a subfolder of an existing one).
2. Go to https://vercel.com, import the repo, and deploy — no build settings
   needed, Vercel auto-detects the `api/contact.js` function.
3. In the Vercel project's **Settings → Environment Variables**, add:
   - `PROTON_SMTP_USER` — the custom-domain address (e.g. `info@abc.be`)
   - `PROTON_SMTP_PASS` — the SMTP token you generated
   - `CONTACT_TO` — where messages should be delivered (usually the same
     address as `PROTON_SMTP_USER`)
   - `ALLOWED_ORIGIN` — your GitHub Pages origin, e.g.
     `https://your-username.github.io`
4. Redeploy so the environment variables take effect.
5. Your function will be live at something like:
   `https://your-project-name.vercel.app/api/contact`

## 3. Point the Astro site at it

In `contact.astro`, set:

```js
const contactApiUrl = 'https://your-project-name.vercel.app/api/contact';
```

Rebuild and redeploy the Astro site to GitHub Pages.

## Notes

- Emails sent this way are **not end-to-end encrypted** (SMTP submission
  never is), but they're still stored with Proton's zero-access encryption
  like any other mail in your inbox.
- The function includes a basic honeypot check on the Astro side, input
  length limits, and email format validation. For heavier spam protection,
  consider adding a CAPTCHA (e.g. Cloudflare Turnstile, which is free) in
  front of the form.
- Vercel's free tier is plenty for a low-traffic contact form.
