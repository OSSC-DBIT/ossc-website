# Troubleshooting

## The site shows "Back in a moment"

A container is starting or has crashed. nginx shows this page instead of a 502 and retries every 5 seconds.

```sh
docker compose ps                    # which service is not healthy?
docker compose logs --tail 100 backend
```

Common causes: `JWT_SECRET` missing or shorter than 32 characters, MongoDB still starting, or a build that failed during `up --build`.

## Admin sign-in "works" but sends me back to the login page

The session cookie is not being kept.

- `COOKIE_SECURE=true` but you opened the site over `http://`: use the `https://` address, or set `COOKIE_SECURE=false` until HTTPS works.
- `APP_URL` does not match the address in the browser (different host, `www`, or port).

## "Too many attempts" on login

The backend limits login attempts per IP for 15 minutes. Wait, or on the server clear the counter:

```sh
docker compose exec redis redis-cli --scan --pattern 'rl:login:*' | xargs -r docker compose exec -T redis redis-cli del
```

## Sign in with Google / GitHub / LinkedIn fails

- **`redirect_uri_mismatch` / "The redirect_uri is not associated with this application"**: the callback registered with the provider is not exactly `{APP_URL}/api/apply/oauth/<provider>/callback`. Check scheme, host, and no trailing slash.
- **The button is missing on `/apply`**: that provider's ID or secret is not set in `.env`, or the backend was not recreated after editing `.env`.
- **LinkedIn "unauthorized_scope_error"**: add the "Sign In with LinkedIn using OpenID Connect" product to the app.
- Run `node scripts/check-oauth.mjs https://your-site` to check each provider.

## Decision emails are not sent

The dashboard's System status shows which providers are active (Resend, then SMTP). When a decision email fails, the admin panel shows the error from each provider; the backend log also notes when Resend failed and SMTP delivered instead (`docker compose logs backend | grep -i email`).

- **Resend 403 / domain not verified**: verify the sender's domain in Resend > Domains, or set `RESEND_FROM` to an address on a verified domain.
- **Resend 401 / 400 API key**: create a new key and update `RESEND_API_KEY`, then `docker compose up -d backend`.
- **SMTP with Gmail**: use an app password, `SMTP_PORT=587`, `SMTP_SECURE=false`.

## The OSS page is empty or old

- `GITHUB_TOKEN` is missing or lacks `read:org`: the sync is refused (the backend log says so).
- Run a sync now: Admin > Contributors > Sync from GitHub, or `docker compose run --rm backend npm run sync-contributions`.
- Only merged PRs to public repositories owned by organizations count. PRs to personal repositories never appear.

## 502 right after `docker compose up -d backend`

Should not happen: nginx re-resolves container IPs every 10 seconds. If it persists, `docker compose restart nginx`.

## Out of disk space

```sh
docker system df
docker image prune -f          # old images from previous builds
docker builder prune -f        # build cache
```

Never run `docker volume prune` on the server: it deletes the database volume if the stack is stopped.

## Hydration warning in the browser console mentioning extra attributes on `<body>`

Caused by browser extensions (Grammarly and similar) that modify the page. It is suppressed on `<body>` and does not affect visitors.
