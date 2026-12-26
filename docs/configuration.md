# Configuration

All configuration is in `.env` at the repository root (copy `.env.example`). `docker compose` passes it to the backend; the frontend only needs `APP_URL`. Never commit `.env`.

After changing `.env`, recreate the services that read it:

```sh
docker compose up -d backend frontend
```

Site content (club name, about text, tracks, stats, FAQ, links, recruitment window, achievements) is not configured here. It is edited live in **Admin > Site content**.

## Core

| Variable | Default | Description |
| --- | --- | --- |
| `APP_URL` | `http://localhost` | Public URL of the site, no trailing slash. Used for OAuth callbacks, links in emails, page metadata, and allowed as a write origin. Must match the browser's address exactly. |
| `HTTP_PORT` | `80` | Host port nginx listens on. Use `8080` with `docker-compose.proxy.yml`. |
| `JWT_SECRET` | none, required | Signs admin and applicant sessions. At least 32 characters: `openssl rand -base64 48`. Changing it signs everyone out. |
| `JWT_TTL` | `7d` | Session lifetime. |
| `COOKIE_SECURE` | `false` | `true` once the site is on HTTPS: cookies become Secure-only and HSTS is sent. Admin sign-in does not stick over plain HTTP when this is `true`. |
| `ALLOWED_ORIGINS` | empty | Extra origins (comma separated) allowed to send write requests. The request's own host and `APP_URL` are always allowed. |
| `MAX_UPLOAD_MB` | `5` | Largest image an admin can upload. nginx allows bodies up to 6 MB. |

Set by `docker-compose.yml`, normally not changed: `NODE_ENV=production`, `MONGO_URI=mongodb://mongo:27017/ossc`, `REDIS_URL=redis://redis:6379`, `UPLOAD_DIR=/app/uploads`, `PORT=4000`.

## First admin

| Variable | Description |
| --- | --- |
| `ADMIN_EMAIL` | Email of the first admin. |
| `ADMIN_PASSWORD` | At least 10 characters. Used only when the database has no admins; remove it after first sign-in. |
| `ADMIN_NAME` | Display name, default `Administrator`. |

More admins are added in **Admin > Admins & account**. To reset a password from the server:

```sh
docker compose exec backend npm run create-admin -- admin@example.com 'a-long-new-password' "Your Name"
```

## GitHub

The OSS page and the admin dashboard read the club's GitHub organization.

| Variable | Default | Description |
| --- | --- | --- |
| `GITHUB_ORG` | `OSSC-DBIT` | Organization whose repos, members and stats are shown. |
| `GITHUB_TOKEN` | empty | Token for the GitHub API. Must be able to read organization members, because memberships are private (see below). Without it the API allows 60 requests an hour and the contribution sync is refused. |
| `GITHUB_CACHE_MINUTES` | `15` | How long org data is cached in Redis. A 24-hour stale copy is kept for GitHub outages. |
| `GITHUB_CONTRIBUTOR_REPOS` | `30` | Club repos scanned for the contributor list (most recently pushed first). |
| `GITHUB_EXCLUDE_MEMBERS` | `dijju,osscdbit` | Org members left out of contributions (faculty coordinator, bots). Comma separated, case-insensitive. |
| `CONTRIBUTIONS_SYNC_HOURS` | `12` | Hours between automatic syncs of members' merged pull requests. `0` turns the background sync off. |

Creating the token (fine-grained, recommended): GitHub > Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate.

1. **Resource owner**: `OSSC-DBIT`, not your own account. With your own account the token works but sees only public members, and new members are not picked up.
2. **Repository access**: Public repositories.
3. **Organization permissions > Members**: Read-only. Nothing else.
4. Set an expiry date, and note who owns the token so it can be replaced in time. An organization owner may have to approve it.

A classic token with only the `read:org` scope works too. Use a separate token for the server and for your own computer.

What the sync counts: merged pull requests by org members to **public** repositories owned by **other GitHub organizations**. Private repositories, personal-account repositories, the club's own org, and members' own repos are never counted. Admins can hide people or add extra GitHub users in **Admin > Contributors**.

## Applicant sign-in (OAuth)

Applicants sign in with Google, GitHub or LinkedIn. A provider appears on `/apply` only when both its ID and secret are set. Configure at least one.

| Variables | Provider console | Callback URL to register |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud Console > APIs & Services > Credentials > Create OAuth client ID (Web application). Configure the consent screen first. | `{APP_URL}/api/apply/oauth/google/callback` |
| `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET` | GitHub organization settings > Developer settings > OAuth Apps > New OAuth App. This is separate from `GITHUB_TOKEN`. | `{APP_URL}/api/apply/oauth/github/callback` |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | LinkedIn Developers > Create app, then add the product "Sign In with LinkedIn using OpenID Connect". | `{APP_URL}/api/apply/oauth/linkedin/callback` |

Scopes requested: Google `openid email profile`, GitHub `read:user user:email`, LinkedIn `openid profile email`. Only the name, a provider-verified email, the account ID and (for GitHub) the username are stored.

Accounts with the same verified email are linked into one applicant. Applicants can also connect GitHub or LinkedIn with a different email from their dashboard. The GitHub and LinkedIn shown on an application always come from these connected accounts, never typed input.

Check that the providers accept your IDs and callbacks:

```sh
node scripts/check-oauth.mjs https://your-site
```

## Email (Resend, then SMTP)

Used for the accept and reject emails sent once per applicant decision. Two providers are supported and tried in this order:

1. **Resend**, when `RESEND_API_KEY` and a sender are set.
2. **SMTP**, when `SMTP_HOST` and `SMTP_FROM` are set.

If Resend fails (outage, revoked key, unverified domain), the same email is sent over SMTP, and the backend log records why. Set both for reliability, or just one. With neither, decisions are saved and the admin panel says no email was sent. The dashboard's System status shows which providers are active.

### Resend

| Variable | Default | Description |
| --- | --- | --- |
| `RESEND_API_KEY` | empty | API key from resend.com > API Keys. "Sending access" is enough. |
| `RESEND_FROM` | `SMTP_FROM` | Sender, e.g. `"OSSC DBIT <ossc@mail.example.org>"`. The domain must be verified in Resend > Domains (add the DNS records it shows, usually SPF and DKIM on a subdomain). |

Each decision email carries an `Idempotency-Key` (application and status), so Resend never delivers the same decision twice if a request is retried.

### SMTP

| Variable | Default | Description |
| --- | --- | --- |
| `SMTP_HOST` | empty | Mail server, e.g. `smtp.gmail.com`. |
| `SMTP_PORT` | `587` | `587` with STARTTLS, or `465` with `SMTP_SECURE=true`. |
| `SMTP_SECURE` | `false` | `true` for implicit TLS (port 465). |
| `SMTP_USER`, `SMTP_PASS` | empty | Credentials. For Gmail or Google Workspace use an app password (needs 2-step verification). |
| `SMTP_FROM` | empty | Sender, e.g. `"OSSC DBIT <ossc@dbit.in>"`. Must be an address the SMTP account may send as. |

## Recruitment form

| Variable | Default | Description |
| --- | --- | --- |
| `CAPTCHA_DIFFICULTY` | `18` | Proof-of-work bits for the self-hosted captcha (8 to 24). Each step doubles the work; 18 takes about 1 to 2 seconds on a mid-range phone. |
| `POLICY_VERSION` | `2026-12-26` | Version of the Privacy Policy and Terms. Stored with every applicant's consent; bump it when either page changes. |

The open and close times of applications are set in **Admin > Site content > Recruitment**, not here.

## ngrok (optional)

Used only with `docker-compose.ngrok.yml`. See [domain.md](domain.md#no-domain-yet-ngrok).

| Variable | Description |
| --- | --- |
| `NGROK_AUTHTOKEN` | From dashboard.ngrok.com > Your Authtoken. |
| `NGROK_URL` | Your dev domain, e.g. `https://your-name.ngrok-free.dev`. `APP_URL` must be the same. |

## Database web UI (optional)

Used only with `docker-compose.dbadmin.yml`. Compose refuses to start it unless all four are set.

| Variable | Description |
| --- | --- |
| `DB_ADMIN_USER`, `DB_ADMIN_PASSWORD` | Basic-auth login for `{APP_URL}/db/`. Use a long random password. |
| `DB_ADMIN_COOKIE_SECRET`, `DB_ADMIN_SESSION_SECRET` | Random strings, e.g. `openssl rand -hex 32`. |

## Production safety checks

The backend refuses to start when `JWT_SECRET` is missing or shorter than 32 characters, and in production when `REDIS_URL` is missing. It logs a warning when no OAuth provider is configured, when SMTP is not configured, when `GITHUB_TOKEN` is missing (the contribution sync is then off), and when no admin exists.
