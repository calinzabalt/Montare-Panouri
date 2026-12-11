# MontarePanouri.ro

[![CI](https://github.com/calinzabalt/Montare-Panouri/actions/workflows/ci.yml/badge.svg)](https://github.com/calinzabalt/Montare-Panouri/actions/workflows/ci.yml)

Lead-generation website for a solar panel and battery storage installer in western Romania. Live at **[montarepanouri.ro](https://montarepanouri.ro)**. I designed and built it in under 10 days.

The site has one job: turn visitors into qualified quote requests. Every page leads to one of five quote forms. All of them post to a single validated API route that emails the lead to the installer over SMTP.

## Stack

- **Next.js 16** (App Router, static generation for every content page)
- **React 19** and **TypeScript** (strict)
- **Tailwind CSS 4**
- **Nodemailer** for SMTP delivery
- **Vitest** for unit tests and **Playwright** for end-to-end tests
- **GitHub Actions** for CI

There is no CMS or database. Content (services, blog posts, FAQs, gallery, company details) lives in typed JSON files under `src/data/`, and every page is prerendered at build time. The only server code is the contact route.

## Architecture

```
 Hero form ────────┐
 Quote section ────┤
 Header modal ─────┼──► submitContact() ──► POST /api/contact ──► validate & trim ──► Nodemailer ──► SMTP ──► installer's inbox
 5-step form ──────┤      (src/lib)            (route handler)
 Contact page ─────┘
```

- **Five forms, one client helper.** Each form builds a `ContactPayload` with a `source` label (so the installer knows which form the lead came from) and calls `submitContact()` in `src/lib/submit-contact.ts`. The helper handles network errors and fires the lead conversion event (only with consent, see below).
- **One validated route.** `src/app/api/contact/route.ts` accepts strings only, trims them, drops empty fields, caps each field at a fixed length (120 characters for a name, 4,000 for a message), and rejects requests without a name and phone (`400`). SMTP failures return a generic `500` without leaking details.
- **Safe email output.** `src/lib/mail.ts` HTML-escapes every value in the email, and sets `Reply-To` only when the visitor gave an email address. SMTP settings come from environment variables and are checked when the route runs.

```
src/
  app/                  routes: pages, api/contact, sitemap.ts, robots.ts
  components/
    layout/             header (with quote modal), footer, breadcrumbs
    sections/           home page sections, including the hero and quote forms
    ui/                 5-step form, quote modal, cookie banner, GA loader
  data/                 JSON content
  lib/                  contact types, submit helper, mail, cookie consent
tests/
  unit/                 Vitest: API route, submit helper, consent parsing
  e2e/                  Playwright: forms, consent, pages and SEO
```

## Consent-first tracking

No tracking script loads before the visitor chooses.

- The cookie banner stores the choice in `localStorage` (`mp_cookie_consent`).
- **GA4** (`gtag.js`) loads only after the visitor clicks Accept, with IP anonymisation. Refusing keeps it off. Refusing after accepting reloads the page to unload it.
- The **Google Ads conversion** (the `manual_event_SUBMIT_LEAD_FORM` event, imported into Ads through GA4) is sent only after a successful submission *and* only when analytics consent is stored.
- "Setări cookie" in the footer reopens the banner at any time.

The Playwright suite checks all of this. It records every request to Google's tracking domains and asserts there are none before consent.

## SEO

- **JSON-LD:** `LocalBusiness` on every page (address, opening hours, areas served), `FAQPage` on the home page and service pages, `Service` on each service page, `BlogPosting` on each article, plus breadcrumbs in the UI.
- **`/sitemap.xml`** and **`/robots.txt`** are generated from the same JSON data as the pages, so new services and articles appear automatically.
- **`/llms.txt`** gives AI crawlers a plain-text summary of the business and its key pages.
- Per-page metadata, Open Graph and Twitter cards, `lang="ro"`, and optimised images through `next/image`.

**PageSpeed Insights (21 Nov 2026):** Performance 100 desktop / 95 mobile, SEO 100.

## Running locally

Requires Node.js 22.

```bash
npm install
cp .env.example .env.local   # fill in SMTP settings to actually receive emails
npm run dev                  # http://localhost:3000
```

Without SMTP settings the site works, but form submissions return an error.

| Script | What it does |
| --- | --- |
| `npm run dev` | Generate favicons from `src/app/icon.svg`, start the dev server |
| `npm run build` | Generate favicons, production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint (Next.js core-web-vitals and TypeScript rules) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright tests against the production build (run `npm run build` first) |
| `npm run check` | Lint, typecheck and unit tests |

## Testing

**No test ever sends a real email.**

**Unit tests (Vitest), `tests/unit/`**, with Nodemailer mocked:

- a valid payload for each of the five forms reaches the mailer with the right subject, sender, recipient and reply-to
- trimming, dropping empty fields, and the length cap for every field
- missing, empty, whitespace-only and non-string name or phone return `400` and send nothing
- malformed JSON, missing SMTP configuration and SMTP failures return a generic `500`
- injection-like input: HTML/script in any field is escaped in the email; header-injection, SQL-like and prototype-pollution strings are handled as inert text
- the client helper's error handling, and the conversion event firing only with consent

**End-to-end tests (Playwright), `tests/e2e/`**, on a desktop Chrome and a Pixel 7 viewport:

- **Forms:** every quote form, including each step of the 5-step form (moving back keeps earlier answers), browser validation, loading state, server error and retry, success state, and the exact payload sent. `/api/contact` is intercepted in the browser. One test lets a request through to the real route to check its `400` message; the server runs with SMTP pointed at an unreachable address, so even that route can't deliver mail.
- **Consent:** no GA4 or Ads requests before consent, GA4 loads after Accept, refusing persists across pages, the footer link reopens the banner, and the conversion event fires only with consent. All Google requests are aborted.
- **Pages and SEO:** every page in the sitemap returns `200` with exactly one `h1` and no runtime errors; unknown routes return `404`; no horizontal scroll on mobile; `sitemap.xml`, `robots.txt` and `llms.txt` serve the right content; JSON-LD on key pages is valid JSON with the expected types; every page has a description and Open Graph/Twitter share images.

```bash
npm test
npm run build && npx playwright install chromium && npm run test:e2e
```

## CI

`.github/workflows/ci.yml` runs on every pull request and every push to `main`:

1. install, lint, typecheck, unit tests, production build
2. Playwright on desktop and mobile against that build, with the HTML report uploaded as an artifact
3. Lighthouse CI on four key pages (`lighthouserc.json`): SEO must score 100, accessibility and best practices at least 90, and layout shift below 0.1. Performance under 90 and LCP over 2.5 s only warn, because shared CI runners are noisier than real devices. Reports are kept as run artifacts and never uploaded publicly.

CI needs no secrets, because everything that would talk to SMTP or Google is mocked.

## Deployment

The site is hosted on **Netlify**, which detects Next.js and runs it through its Next.js adapter: static pages are served from the CDN, and `/api/contact` runs as a serverless function.

- **Build command:** `npm run build`. Netlify sets the publish directory itself, so the repo needs no `netlify.toml`.
- **Environment variables:** set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` and `MAIL_TO` (see `.env.example`) under *Site configuration → Environment variables*. Never commit them.
- **Branches:** pushes to `main` deploy to production. Pull requests get a deploy preview. A preview has the same SMTP variables unless they are scoped to production only, so scope them before testing forms on a preview.

GitHub Actions only tests the code. Netlify does the deploying.

---

Built by [calinzabalt](https://github.com/calinzabalt). Content and branding belong to the client (BRE SOLAR S.R.L.).
