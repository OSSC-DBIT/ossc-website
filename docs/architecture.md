# Architecture

## Overview

```
                      ┌──────────────────────────── Docker network "internal" ────────────────────────────┐
browser ── :80 ──► nginx ── /api, /uploads ──► backend (Express 5, :4000) ──► MongoDB 8 (content, applications)
                    │                              │                      └─► Redis 8 (OAuth state, rate limits, caches)
                    │                              └─► GitHub API, OAuth providers, Resend / SMTP
                    └── everything else ─────► frontend (Next.js 16, :3000) ── server-side fetch ──► backend
```

- **nginx** is the only container with a published port. It adds security headers, per-IP rate limits, gzip and long caching for static assets, and serves a "Back in a moment" page while a container restarts. It re-resolves container names, so recreating a container does not need an nginx restart.
- **frontend** renders every public page on the server on each request (content is edited live), and serves the admin panel as a client-side app.
- **backend** is a JSON API. It owns validation, sessions, OAuth, the captcha, emails, uploads, and the GitHub sync.
- **MongoDB** holds all data. **Redis** holds rate-limit counters, OAuth state, captcha challenges and GitHub caches; it is safe to lose.

## Repository layout

```
backend/
  src/
    app.js                 Express app: helmet, origin check, routes, error handler
    server.js              Startup: config checks, DB, Redis, background jobs
    config.js              Every environment variable, in one place
    db.js                  Mongo connection and first-admin bootstrap
    middleware/auth.js     Admin and applicant sessions (JWT in httpOnly cookies)
    models/                Mongoose models: one file per collection (see Data model)
    routes/                One router per area (see docs/api.md)
    services/              github.js (org data), contributions.js (member PR sync), captcha.js, oauth.js, applicants.js, admins.js, drives.js, blocks.js, mail.js
    lib/                   validators.js (zod schemas), crud.js (generic admin CRUD), limiter.js, kv.js (Redis), mailer.js, usn.js, application.js
    scripts/               create-admin, sync-contributions
  test/                    vitest + supertest against an in-memory MongoDB
frontend/
  src/
    app/(site)/            Public pages: home, events, oss, members, apply, privacy, terms
    app/admin/             Admin login and panel pages
    app/                   robots.ts, sitemap.ts, llms.txt/ for search engines and AI assistants
    components/site/       Public UI: header, footer, cards, OSS explorer, home sections
    components/admin/      Admin shell, resource manager, form controls
    components/apply/      Sign-in, application form, captcha
    components/ui/         shadcn/ui primitives
    components/*.tsx       Vendored React Bits effects (Aurora, MagicBento, FlowingMenu, LogoLoop, ...)
    lib/                   API clients (server and browser), types, helpers
nginx/conf.d/ossc.conf     Reverse proxy config
deploy/                    deploy.sh (run by GitHub Actions) and rotate-secrets.sh (run by hand), both on the server
.github/workflows/         ci.yml (every pull request) and deploy.yml (dev and main)
scripts/                   e2e.mjs, check-oauth.mjs, shot.mjs and crop.mjs (screenshots for UI review)
docker-compose*.yml        Base stack and optional overlays
```

## Requests

**Public page.** The browser asks nginx for `/members`. nginx forwards to the frontend, which fetches `/api/settings`, `/api/members` and `/api/contributions` from the backend over the internal network (`API_INTERNAL_URL`), renders HTML, and returns it. No database access happens in the frontend.

**Admin action.** The admin panel calls `/api/...` from the browser with the `ossc_session` cookie. The backend checks the cookie (`requireAuth`), checks that the request's `Origin` is the site itself (CSRF defence on top of the `SameSite=Strict` admin cookie), validates the body with zod, and writes to MongoDB.

**Applicant sign-in.** The applicant ticks the Terms and Privacy Policy box, and `/api/apply/oauth/<provider>/start` refuses to go on without `consent=1`. It stores a random state in Redis and redirects to the provider. The callback verifies the state, exchanges the code, reads the verified email and account ID, finds or links the applicant, and sets the `ossc_applicant` cookie (`SameSite=Lax`, because it is set at the end of a redirect that starts on the provider's site). GitHub and LinkedIn are read from these connected identities, never from form input.

**Application submit.** The form requests a captcha challenge bound to the applicant, a Web Worker solves the SHA-256 proof of work, and the server checks it is fresh, unused and theirs, plus the honeypot field, timing, consent and all the USN rules, before saving. `kind` says which drive it is for.

**Search engines.** `lib/seo.ts` builds page titles, canonical addresses and structured data from the live content. The public address is fixed there (`SITE_URL`), so staging and local copies point to the real site; nginx also sends `noindex` for host names containing `staging`.

## Background jobs

Started by `server.js` in the backend process:

- **Contribution sync**, every `CONTRIBUTIONS_SYNC_HOURS`. Reads the org member list, searches each member's merged public PRs, keeps only repositories owned by other organizations, and stores them on `Contributor` documents. Core members found this way are imported into Members. Can also be started from Admin > Contributors or `npm run sync-contributions`.
- **Mail queue**. Sends admin messages about two a second and continues after a restart.
- **GitHub org cache**, refreshed on demand with a `GITHUB_CACHE_MINUTES` TTL and a 24-hour stale fallback.

## Data model

| Collection | Holds |
| --- | --- |
| `settings` | One document (`key: "site"`) with all site content and the two current drives: `recruitment` (members) and `coreRecruitment` (core team, no name when there is none). |
| `drives` | Every drive: kind, positions, start and end, and the statistics saved when it ended. |
| `admins` | Admin accounts (bcrypt password hashes). |
| `applicants` | People who signed in on `/apply`, with their linked OAuth identities, the consent given at sign-in, and decisions on applications they withdrew. |
| `applications` | One per applicant and drive: academic details, position (core team), connected profiles, consent record, status and review history. |
| `members` | People on the Members page, by group (core, member, mentor, faculty, alumni). |
| `events`, `projects` | Events and curated club projects. |
| `contributors` | Tracked GitHub users and their synced merged pull requests. |
| `owners` | Owners of the repositories members contributed to, and whether each is an organization. |
| `blocks` | People who cannot apply, by email, USN, phone and linked accounts. |
| `mails` | Messages sent from the admin panel and the state of each recipient, for a year. |
| `auditlogs` | Admin changes and exports. |

## Security measures

- Sessions are JWTs in `httpOnly` cookies: `SameSite=Strict` for admins, `Lax` for applicants; `Secure` and HSTS with `COOKIE_SECURE=true`.
- Write requests must come from the site's own origin or `APP_URL`.
- Rate limits at two layers: nginx per IP, and the backend in Redis (login and OAuth per IP; captcha and submissions per applicant, because a campus shares one IP).
- Every request body is validated with a zod schema before it reaches the database.
- Uploads are images only, size-capped, stored with random file names, and served with `nosniff`.
- Pages send a Content-Security-Policy (`frontend/next.config.ts`): scripts, workers and requests only from the site itself.
- Admin changes and exports are recorded in `auditlogs` for a year, without request bodies.
- Changing an admin's password invalidates that admin's other sessions.
- CSV exports neutralise spreadsheet formulas.
- MongoDB and Redis are never published on the host.
