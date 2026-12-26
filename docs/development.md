# Development

## Requirements

- Node.js 24 (the Docker images use `node:24-alpine`)
- Docker, for MongoDB and the full stack
- Git

## Run locally

```sh
git clone https://github.com/OSSC-DBIT/ossc-website.git
cd ossc-website
docker run -d --name ossc-mongo -p 27017:27017 mongo:8
```

Backend (terminal 1):

```sh
cd backend
npm install
npm run dev          # http://localhost:4000, restarts on change
```

Without `REDIS_URL` the backend uses an in-memory store, which is fine for development. Without `JWT_SECRET` it uses a development-only secret. To get an admin, create one:

```sh
npm run create-admin -- dev@example.com 'dev-password-123' "Dev"
```

Frontend (terminal 2):

```sh
cd frontend
npm install
npm run dev          # http://localhost:3000, proxies /api and /uploads to :4000
```

Open http://localhost:3000 and http://localhost:3000/admin.

### Applicant sign-in locally

Register an OAuth app with the callback `http://localhost:3000/api/apply/oauth/<provider>/callback`, put its ID and secret in a `.env` the backend can read (or export them in the shell), and set `APP_URL=http://localhost:3000`. GitHub OAuth apps are the quickest to create for this.

### Full stack locally

```sh
cp .env.example .env     # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up -d --build
```

The site is then at http://localhost (or `HTTP_PORT`).

## Checks

```sh
cd backend && npm test                # vitest: unit + API tests against an in-memory MongoDB
cd frontend && npm run typecheck      # tsc --noEmit
cd frontend && npm test               # vitest: helper functions
cd backend && npm run lint            # eslint; the same script exists in frontend
cd frontend && npm run build          # production build
```

Redis-specific tests run when `TEST_REDIS_URL` is set:

```sh
docker run -d --rm -p 6390:6379 --name ossc-test-redis redis:8-alpine
TEST_REDIS_URL=redis://127.0.0.1:6390 npm test
```

## End-to-end test

`scripts/e2e.mjs` drives the running stack: admin login, content edits, an application from a seeded applicant, review, and the decision email caught by Mailpit. It creates and deletes its own records and restores the recruitment window afterwards. Do not run it against production.

Real Google, GitHub and LinkedIn logins cannot be automated, so the applicant is seeded in MongoDB with a linked GitHub identity and a session is minted with your `JWT_SECRET`:

```sh
docker compose -f docker-compose.yml -f docker-compose.mail-test.yml up -d --build
export E2E_APPLICANT_ID=$(docker compose exec -T mongo mongosh ossc --quiet --eval "print(db.applicants.insertOne({primaryEmail:'e2e.student@example.com',emails:['e2e.student@example.com'],identities:[{provider:'github',providerId:'e2e-1',email:'e2e.student@example.com',login:'octocat',profileUrl:'https://github.com/octocat'}]}).insertedId.toString())")
E2E_JWT_SECRET="$JWT_SECRET" node scripts/e2e.mjs http://localhost:80 "$ADMIN_EMAIL" "$ADMIN_PASSWORD"
docker compose exec -T mongo mongosh ossc --quiet --eval "db.applicants.deleteMany({primaryEmail:'e2e.student@example.com'})"
```

Mailpit's inbox is at http://localhost:8025.

`scripts/check-oauth.mjs <url>` checks that each configured provider accepts your client ID and callback URL.

## Screenshots for UI review

`scripts/shot.mjs` captures pages with headless Chrome over the DevTools protocol. It looks for Chrome at the default Windows path; set `CHROME` to the browser binary elsewhere (for example `CHROME=/usr/bin/google-chrome`). Use it to attach desktop and phone screenshots to UI pull requests.

```sh
node scripts/shot.mjs http://localhost:3000/ home.png 1440          # full page, desktop
node scripts/shot.mjs http://localhost:3000/ home-phone.png 390     # full page, phone
SHOT_AT=0,900,1800 node scripts/shot.mjs http://localhost:3000/ home.png 390   # viewport shots at these scroll offsets
SHOT_LOGIN="admin@example.com:password" node scripts/shot.mjs http://localhost:3000/admin admin.png 390
node scripts/shot.mjs http://localhost:3000/ "" 390 --eval "document.documentElement.scrollWidth"   # prints 390 if nothing overflows
node scripts/crop.mjs home.png 1600                                  # split a tall capture into parts
```

Use a production build (`npm run build && npm start`) for screenshots; dev mode is slow enough that animations are caught half-way. Admin pages need HTTPS when `COOKIE_SECURE=true`.

## Adding things

- **A backend field**: update the Mongoose model, the zod schema in `src/lib/validators.js`, the TypeScript type in `frontend/src/lib/types.ts`, and add a test in `backend/test/`.
- **A site content field**: also add a default in `backend/src/models/Settings.js` and `frontend/src/lib/fallback.ts`, and an editor in `frontend/src/app/admin/(panel)/settings/page.tsx`.
- **An admin list page**: reuse `ResourceManager` (`frontend/src/components/admin/ResourceManager.tsx`) with a field list, like `admin/(panel)/events/page.tsx`.
- **A shadcn/ui component**: `npx shadcn@latest add <name>`. **A React Bits component**: `npx shadcn@latest add @react-bits/<Name>-TS-TW`. Re-pin any dependency versions it loosened, and check that it renders visible content before hydration.

See [design.md](design.md) for the visual rules.
