# Contributing to the OSSC website

Thanks for helping build the club's site. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to help

- Fix a bug or a UI problem (check the issues labelled `good first issue`).
- Improve mobile layouts, accessibility or performance.
- Improve the docs in [`docs/`](docs/).
- Report a bug with steps to reproduce, the page URL, and a screenshot.

Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Getting set up

Follow [docs/development.md](docs/development.md). In short:

```sh
docker run -d --name ossc-mongo -p 27017:27017 mongo:8
cd backend && npm install && npm run dev       # API on http://localhost:4000
cd frontend && npm install && npm run dev      # site on http://localhost:3000
```

You need Node.js 24 and Docker (or a local MongoDB).

## Workflow

1. Fork the repository (members of the org can create a branch directly).
2. Create a branch from `dev`: `git switch dev && git pull && git switch -c fix/members-card-overflow`.
3. Make your change. Keep each pull request focused on one thing.
4. Run the checks below. All must pass.
5. Open a pull request against `dev`. Fill in what changed, why, and how you tested it. Add before/after screenshots for UI changes (desktop and a 390px phone width).

Nobody pushes directly to `dev` or `main`. A core member reviews and merges.

Merging to `dev` deploys [staging](https://ossc-staging.ossc-dbit.org.in). After checking it there, a core member opens a pull request from `dev` to `main`, which deploys the live site. Add a line to [CHANGELOG.md](CHANGELOG.md) for anything visitors or admins will notice.

### Checks

```sh
cd backend && npm run lint && npm test    # ESLint; unit and API tests (in-memory MongoDB)
cd frontend && npm run lint && npm test   # ESLint; helper tests
cd frontend && npm run typecheck     # TypeScript
cd frontend && npm run build         # production build
```

When you fix a bug in the backend, add a test that fails without your fix.

### Commit messages

Short, imperative and specific: `Fix focus jumping to the close button in admin modals`, not `fixes` or `update`. Explain the reason in the body when it is not obvious.

## Code guidelines

### General

- Match the style of the surrounding code. Do not reformat files you did not otherwise change.
- Pin dependencies to exact versions (`"motion": "12.43.0"`, not `^12.43.0`). `npx shadcn add` loosens pins; re-pin after using it.
- No secrets in code, tests or screenshots. Configuration goes through `.env` and `backend/src/config.js`.

### Backend (`backend/`)

- Express 5, Mongoose, zod. Validate every request body with a schema in `src/lib/validators.js`.
- Admin-only routes use `requireAuth`. Applicant routes use the applicant session, never trust IDs from the body.
- GitHub and LinkedIn on an application come only from OAuth, never from typed input.
- The OSS page shows only public contributions to repositories owned by GitHub organizations. Do not add private or personal-account data.

### Frontend (`frontend/`)

- Next.js App Router, React 19, Tailwind CSS 4, shadcn/ui and React Bits components.
- Use the design tokens from `src/app/globals.css` (`bg-card`, `text-muted-foreground`, `border-border`, `text-brand`, `btn-primary`, `btn-ghost`, `card`, `input`, `chip`). Do not hard-code new colours.
- Sentence case for headings, labels and buttons. No ALL-CAPS labels.
- Every page must work at 390px wide with no horizontal scrolling.
- Content must be visible without JavaScript and with reduced motion. Use `Reveal` from `src/components/fx.tsx` for scroll animations; React Bits components that render hidden until hydration are not allowed.
- Use real `<button>` and `<a>` elements, label every input, and give icon-only buttons an `aria-label`.

See [docs/design.md](docs/design.md) for the design system.

## Questions

Ask in the club Discord or open a discussion on the repository.
