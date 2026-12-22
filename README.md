# Hisaab

**Your money, clearly.** Track what you spend, keep to a budget, set money aside for goals, and split with friends when you need to.

**Live app:** https://hisaab-barabar-one.vercel.app/

## What it does

- **Safe to spend today.** Budget minus what you have spent, subscriptions still due and money set aside for goals, spread over the days left in line with your own weekday habits. Tap it to see every line of the working.
- **Type to add.** `zomato 349 dinner yesterday upi` or `paanch sau ka petrol`. A 3,700-term dictionary (merchants, dishes, services, Hinglish) with typo tolerance, runs on the device.
- **Subscriptions and rent.** Monthly, weekly or yearly payments are logged automatically on their due date.
- **Invite links** for groups: the host makes a one-time link (dies after one person joins) or a 24-hour link, can switch any link off, and anyone with a dead link sees a clear page (expired, already used, turned off, group full, invalid).
- **Saving goals** with a monthly set-aside, alerts when a purchase hurts today, the month or a goal.
- **Monthly statement** as a bento screen and a real vector PDF (selectable text), plus CSV.
- **Groups** for trips and flats: split equally, by amount, percent, shares or itemised; settle over UPI with a confirmation step.

## Run it locally

```
node server.js                 # http://127.0.0.1:8787, Node 20+, no packages to install
DEV_AUTH=1 PORT=3111 node server.js   # lets you sign in with any email (testing only)
```

Opening `public/index.html?demo` in a browser (or serving `public/` statically) runs the offline demo with sample data.

## Deploy on Vercel

The repo is a static site (`public/`) plus one serverless function (`api/index.js`).

1. Import the repo. Build command and framework are already set in `vercel.json`.
2. Add a Redis database (Vercel Marketplace, Upstash). It supplies `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
3. Set the environment variables below, then redeploy.

| Variable | Required | What it is |
|---|---|---|
| `GOOGLE_CLIENT_ID` | for Google sign-in | OAuth Web client ID (see next section) |
| `CRON_SECRET` | recommended | protects the daily backup endpoint |
| `RESEND_API_KEY` + `MAIL_FROM` | for email sign-in | send one-time codes with Resend, or use SMTP below |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `MAIL_FROM` | alternative | any SMTP provider |
| `DEV_AUTH` | **never in production** | the server refuses to start with it when `NODE_ENV=production` |

## Google sign-in: the one setting that must match

In [Google Cloud Console](https://console.cloud.google.com/) go to **APIs and Services, Credentials**, open your **OAuth 2.0 Client ID** (type: Web application) and add every address the app is served from under **Authorised JavaScript origins**. No path, no trailing slash:

```
https://hisaab-barabar-one.vercel.app
https://hisaab-barabar-longjumpingwolfs-projects.vercel.app
http://localhost:3111          (for local testing)
```

If an address is missing, Google shows a button that does nothing, and the browser console says `The given origin is not allowed for the given client ID`. If you add a custom domain later, add it here too. No client secret is needed: the server verifies Google's signed ID token itself.

## Email sign-in (optional)

Set `RESEND_API_KEY` and `MAIL_FROM` (a sender address on a domain you have verified with Resend), or the `SMTP_*` variables. When one is set, "Continue with email" appears on the sign-in screen and people get a six-digit code.

## Privacy and data

Personal wallets are visible only to their owner. Groups are visible only to members. No analytics, no ads. Settings, Your data lets people download everything as JSON and delete their personal data. The server keeps a daily backup (30 days).

## Develop

```
node --test tests/recurring.test.js tests/api-recurring.test.js tests/features.test.js tests/safe.test.js tests/smart.test.js tests/art.test.js
node sync-core.js        # after editing core.js: copies it into the inline copy in public/index.html
node docs/logo/build.js  # regenerates the logo files and public/brand.js
```

Layout: `core.js` (rules and money maths, runs on server and in the browser), `server.js` (API), `store.js` (Redis), `public/smart.js` (type-to-add dictionary), `public/art.js` (statement artwork and charts), `public/vendor/` (jsPDF, svg2pdf and fonts, loaded only when a PDF is made).

## Design

Brand sheet: `docs/logo/brand-sheet.html`. Design explorations: `docs/design-directions.html`, `docs/gallery.html`. Product checklist: `docs/INDIVIDUAL-FIRST-CHECKLIST.md`. A sample statement: `docs/sample-statement.pdf`.
