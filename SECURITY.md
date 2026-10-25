# Security policy

This site stores applicants' personal data (names, emails, phone numbers, USNs), so security reports are taken seriously.

## Reporting a vulnerability

Do not open a public issue. Use GitHub's private reporting instead:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability** and describe the problem, how to reproduce it, and what an attacker could do.

If private reporting is unavailable, message a core member or an organization owner of [OSSC-DBIT](https://github.com/OSSC-DBIT) directly on the club Discord.

You can expect an acknowledgement within a week. Please give us a reasonable time to fix the issue before disclosing it.

## Scope

In scope: the code in this repository (backend API, frontend, nginx config, Docker setup).

Out of scope: denial of service by traffic volume, social engineering of club members, and issues in third-party services (Google, GitHub, LinkedIn, ngrok).

## Supported versions

Only the latest commit on `main` is deployed and supported.

## For maintainers

- Never commit `.env`. It holds `JWT_SECRET`, OAuth secrets, SMTP and GitHub tokens.
- Rotate `JWT_SECRET` (signs out every admin and applicant) and any leaked provider secret immediately if one is exposed.
- Keep the database UI (`docker-compose.dbadmin.yml`) stopped when not in use.
