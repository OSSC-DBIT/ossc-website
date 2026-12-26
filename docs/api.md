# API reference

The backend serves JSON under `/api`. Public endpoints need no session. Admin endpoints need the `ossc_session` cookie from `POST /api/auth/login`. Applicant endpoints need the `ossc_applicant` cookie from an OAuth sign-in.

Write requests (`POST`, `PUT`, `PATCH`, `DELETE`) must come from the site's own origin or `APP_URL`; others get `403`. Errors are `{ "error": "message" }`, with `details` for validation errors.

## Public

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Liveness check used by Docker. |
| GET | `/api/settings` | Site content and recruitment window. |
| GET | `/api/events` | Published events. Query: `status=upcoming\|past`, `limit`. |
| GET | `/api/events/:id` | One event by id or slug. |
| GET | `/api/members` | Members, all groups. |
| GET | `/api/projects` | Curated club projects. |
| GET | `/api/github/overview` | Club org repos, stars, languages, contributors (cached). |
| GET | `/api/contributions` | Members' merged PRs to other organizations: totals, organizations, contributors, monthly and weekly counts, recent PRs. |
| GET | `/api/contributions/core-members` | Org members shown as core members. |

## Applicant (`/api/apply`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/options` | Enabled sign-in providers, form options, and `drives`: the members drive and, when there is one, the core team drive, each with `kind`, `positions` and `window`. |
| GET | `/oauth/:provider/start` | Redirect to Google, GitHub or LinkedIn. Signing in needs `?consent=1` (Terms and Privacy Policy accepted). `?mode=connect` links the account to the signed-in applicant, `?mode=admin` signs in an admin, `?mode=admin-connect` links it to the signed-in admin. |
| GET | `/oauth/:provider/callback` | Provider redirect target; signs in or links, then redirects to `/apply` or `/admin`. |
| GET | `/mine` | The signed-in applicant, linked identities, the application in one current drive (`?kind=members\|core`; by default the open one, members first), `applied` (kinds they applied to), earlier ones, and whether they are locked or blocked. |
| POST | `/captcha` | Issue a proof-of-work challenge. |
| POST | `/` | Create or update the application (`kind`, captcha solution, consent and honeypot included). |
| DELETE | `/mine` | Withdraw the application in a current drive (`?kind=`). A decision still counts for that drive. |
| DELETE | `/mine/:id` | Delete one of the applicant's own applications, also from an earlier drive. |
| DELETE | `/identities/:provider` | Disconnect a linked account (one must remain). |
| POST | `/logout` | End the applicant session. |

## Admin

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/auth/login` | `{ email, password }`. Rate limited: 10 attempts per 15 minutes per IP. |
| GET | `/api/auth/providers` | Sign-in providers the login page offers (public). |
| DELETE | `/api/auth/identities/:provider` | Disconnect an account from the signed-in admin. |
| POST | `/api/auth/logout` | End the admin session. |
| GET | `/api/auth/me` | The signed-in admin. |
| POST | `/api/auth/password` | Change own password. Signs out every other session of that admin. |
| GET, POST, DELETE | `/api/admins`, `/api/admins/:id` | List, add, remove admins. |
| GET | `/api/audit` | Recent admin changes and exports. Query: `limit`. |
| GET | `/api/dashboard` | Dashboard counts and system status. |
| POST | `/api/github/refresh` | Refresh cached org data. |
| PUT | `/api/settings` | Replace site content. |
| GET | `/api/projects?all=1` | Projects, also unpublished ones (same for events and members). `featured` ones are on the home page. |
| POST | `/api/uploads` | Upload an image (`multipart/form-data`, field `file`). |
| POST, PATCH, DELETE | `/api/events`, `/api/members`, `/api/projects` (`/:id`) | Create, update, delete content. |
| GET | `/api/applications` | List with filters: `drive` (`(unnamed)` for the one without a name), `q`, `year`, `branch`, `section`, `status`, `entry`, `profiles`, `language`, `coding`, `from`, `to`, `sort`. |
| GET | `/api/applications/stats` | Chart data for Insights (same filters). |
| GET | `/api/applications/export` | CSV (same filters). |
| GET, PATCH, DELETE | `/api/applications/:id` | Read, set status (sends the decision email), delete. `shortlisted` means accepted for the test (with `nextTestDate`, `testTime`, `testVenue`, `reason`), `accepted` means selected. |
| POST | `/api/applications/:id/resend-email` | Send the decision email again. |
| GET, POST | `/api/drives` | List drives with statistics; start a new one with `{ name, kind, positions }` (`kind`: `members` or `core`). One of each kind can be current; the apply endpoints take `kind` to choose. |
| POST | `/api/drives/end-core` | End the core team drive without starting another. |
| POST | `/api/drives/rename` | `{ from, to, positions }` (`positions` for core team drives). |
| POST | `/api/drives/purge` | `{ name }`: delete a past drive's applications, keeping its statistics. |
| GET, POST | `/api/blocks` | List blocks; block by `applicationId`, `applicantId`, or `email`, `usn`, `phone`, `github`. |
| DELETE | `/api/blocks/:id` | Unblock. |
| GET, POST | `/api/mail` | List sent messages; send one: `{ requestId, subject, body, button, audience }`. |
| POST | `/api/mail/audience`, `/api/mail/preview`, `/api/mail/test` | Count recipients, render, send a test to `to`. |
| GET | `/api/mail/:id` | A message with the state of each recipient. |
| POST | `/api/mail/:id/stop`, `/api/mail/:id/resume` | Stop sending; send to those not reached yet. |
| GET | `/api/applicants` | Sign-ins with summary. Query: `q`, `applied`, `provider`, `sort`. |
| GET | `/api/applicants/export` | Sign-ins as CSV. |
| DELETE | `/api/applicants/:id` | Delete a person's sign-in, linked accounts and applications. |
| POST | `/api/applicants/purge-unapplied` | `{ olderThanDays }`: delete sign-ins that never applied. |
| GET | `/api/contributors` | Tracked contributors and sync state. |
| POST | `/api/contributors/sync` | Start a full sync. |
| POST | `/api/contributors` | `{ login }`: track a GitHub user. |
| POST | `/api/contributors/import-members` | Import org members as core members. |
| PATCH | `/api/contributors/:id` | Hide or show. |
| POST | `/api/contributors/:id/sync` | Sync one person. |
| DELETE | `/api/contributors/:id` | Stop tracking. |

The route files in `backend/src/routes/` are the source of truth; request bodies are defined by the zod schemas in `backend/src/lib/validators.js`.
