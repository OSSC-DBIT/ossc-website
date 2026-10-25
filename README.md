# OSSC website

Website and admin panel of the **OpenSource Students Club (OSSC)**, Department of Computer Science and Engineering, Don Bosco Institute of Technology, Bangalore.

- **Public site**: home, events, open source (members' merged pull requests to GitHub organizations), members, recruitment, privacy policy and terms.
- **Admin panel** at `/admin`: applications review with filters and charts, sign-ins, contributors, events, members, projects, site content and admins. Works on phones.
- **Self-hosted** with Docker Compose: nginx, Next.js, Express, MongoDB and Redis. No third-party captcha or analytics.

```
browser -> nginx :80 -> /api, /uploads -> backend (Express) :4000 -> MongoDB, Redis
                     -> everything else -> frontend (Next.js) :3000
```

## Features

- Applicant sign-in with Google, GitHub or LinkedIn, with accounts linked by verified email. GitHub and LinkedIn on an application come only from connected accounts.
- Recruitment form with VTU USN validation, a self-hosted proof-of-work captcha, a honeypot field, and recorded consent to the Privacy Policy and Terms.
- Review workflow with filters, CSV export (formula-safe), insights charts, and one decision email per applicant through Resend, with SMTP as the fallback.
- OSS page built from a scheduled sync of members' merged pull requests to **public** repositories owned by GitHub **organizations** (no private or personal-account repositories).
- All site content (hero, about, tracks, stats, FAQ, achievements, links, recruitment window) edited live from the admin panel.
- Design system on shadcn/ui and React Bits in the club's aubergine and orange, mobile first, readable without JavaScript and with reduced motion.

## Quick start

Requires Docker with the Compose plugin.

```sh
git clone https://github.com/OSSC-DBIT/ossc-website.git
cd ossc-website
cp .env.example .env
# Set at least JWT_SECRET (openssl rand -base64 48), ADMIN_EMAIL, ADMIN_PASSWORD and APP_URL.
docker compose up -d --build
docker compose ps        # every service should be healthy
```

Open http://localhost and sign in at http://localhost/admin.

## Documentation

| Guide | For |
| --- | --- |
| [Deploying on your own server](docs/deployment.md) | Fresh Linux server to a running site: Docker, firewall, `.env`, backups, updates, logs |
| [Domain and HTTPS](docs/domain.md) | Pointing an existing domain at the server, TLS with Caddy, certbot or Cloudflare, OAuth callbacks, moving off ngrok |
| [Configuration](docs/configuration.md) | Every environment variable: GitHub, OAuth providers, Resend and SMTP, captcha, optional services |
| [Admin guide](docs/operations.md) | Running a recruitment drive, managing members, the OSS page and site content, privacy duties |
| [Architecture](docs/architecture.md) | How the pieces fit, request flows, background jobs, data model, security measures |
| [API reference](docs/api.md) | Every backend endpoint |
| [Development](docs/development.md) | Local setup, tests, end-to-end test, screenshot tooling, adding features |
| [Design system](docs/design.md) | Colours, type, components and UI rules |
| [Troubleshooting](docs/troubleshooting.md) | Common problems and fixes |

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui, React Bits, Motion, GSAP |
| Backend | Node.js 24, Express 5, Mongoose 9, zod 4, Nodemailer, Resend API |
| Data | MongoDB 8, Redis 8 |
| Edge | nginx 1.29 |
| Tests | Vitest, Supertest, mongodb-memory-server |

## Contributing

Contributions from club members and anyone else are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE), copyright OSSC DBIT.
