# Running the club site (admin guide)

Everything on the public site is managed from the admin panel at `/admin`. Sign in with your admin email and password.

## Panel sections

| Section | What you do there |
| --- | --- |
| **Dashboard** | Counts of applications, events, members and projects; system status (recruitment, sign-in providers, email, captcha, Redis, GitHub); upcoming events and latest applications. |
| **Insights** | Charts for applications per day, status, years, branches, languages, connected profiles and coding profiles. Every chart follows the filters. |
| **Applications** | Review applications, filter, export CSV, set status. |
| **Sign-ins** | Everyone who signed in on `/apply`, including people who never submitted. Export, delete one person's data, or purge sign-ins without an application. |
| **Contributors** | GitHub users tracked for the OSS page. Hide or show people, add extra users, start a sync. |
| **Events** | Create and edit events (date, place, online/offline, registration link, cover image). |
| **Members** | People on the Members page: photo, name, role, group, GitHub, LinkedIn, website, bio. |
| **Projects** | Curated club projects shown on the OSS page. |
| **Site content** | Club name, hero, about, mission, vision, stats, tracks, FAQ, achievements, social links, recruitment window. |
| **Admins & account** | Change your password (signs out your other devices), add or remove admins, see recent admin activity. |

On a phone, open the menu with the button at the top right. Tables become cards on small screens.

## Recruitment drive

1. **Drives > Start a new drive**: give it a name. Earlier applications are kept, and everyone who was not accepted can apply again. Then in **Site content > Recruitment** switch applications on and, optionally, set the closing time (IST). The home page and `/apply` show the state immediately.
2. Applicants sign in with Google, GitHub or LinkedIn, connect GitHub and/or LinkedIn (at least one is required), fill in the form, accept the Privacy Policy and Terms, complete the captcha and submit. They can edit until a reviewer decides, and withdraw at any time.
3. **Applications**: filter by year, branch, section, entry type, profiles, languages, coding profiles and dates. Open an application to read it.
4. Set the status to **Under review** while you shortlist. **Accepted** or **Rejected** sends one email to the applicant (a rejection can include feedback and the next test date). A decision is final for the drive, even if the applicant withdraws. If the email fails, open the application and use **Send decision email**.
5. **Export CSV** for offline work. Exports respect the current filters.
6. After the drive, switch applications off. Add the confirmed people under **Members**.

**Past drives** stay under **Drives** with their numbers. Open one in Applications or Insights, or export its CSV. Both pages start on the current drive; pick another one, or **All drives**, at the top. **Delete applications** on a past drive removes the personal data and keeps the statistics.

**Blocking**: use **Block** in an application, the block button in **Sign-ins**, or **Blocked > Block someone** for typed-in details. A blocked person can sign in but cannot submit or edit, also not from another account sharing an email, USN, phone or linked account. They never see the reason. Remove a block under **Blocked**.

Rules enforced on every application (ported from the previous club site): VTU USN format with college code `1DB`, admission year matching the academic year and lateral entry, branch code, registration numbers for 1st years and lateral 2nd years, and one application per email, USN and phone.

## Members page

- **Core members** are imported automatically from the GitHub org on each contribution sync (excluding `GITHUB_EXCLUDE_MEMBERS`). Edit them in **Members** to set the real name, photo, role and LinkedIn: imported entries start with the GitHub username as the name.
- **Faculty leads** (convener, coordinator) appear first here and in their own block on the home page. The first two are created on first start; edit or remove them in **Members**.
- **Members**, **Mentors** and **Alumni** are added by hand. Empty optional groups are hidden on the site.
- Photos: upload a square or 4:5 image. Without one, the GitHub avatar is used.

## OSS page

The page shows merged pull requests by club members to public repositories owned by GitHub organizations, grouped by organization and by member, plus the club's own repositories and curated **Projects**.

- Data refreshes every 12 hours. **Contributors > Sync from GitHub** runs it immediately.
- Hide someone from the page with the toggle in **Contributors**.
- Track a person who is not in the org (for example a new member before they are invited) with **Track member** (enter their GitHub username).

## Home page content

- **Hero title and sentence**: Site content > Hero.
- **About the club**: the about text, the first two stats, and the mission.
- **What we work on**: the tracks. Each track's tags scroll across the row on hover.
- **Achievements**: entries from Site content > Achievements (title, description, date, link) come first, followed by automatic milestones for the organizations members have contributed to.
- **The core team**: every core member. Faculty have their own **Faculty leads** block above it.
- **Events**: the next three upcoming events, or an empty state with the Discord link.

Changes appear on the next page load; there is no publish step.

## Privacy duties

The site stores applicants' personal data. Keep to these:

- Give admin accounts only to people who run recruitment, and remove them when they leave.
- Delete people who ask for it: **Sign-ins > delete** removes their sign-in, linked accounts and applications in every drive. A block is kept until you remove it.
- Delete the applications of past drives you no longer need (**Drives > Delete applications**).
- After a drive, purge old sign-ins without an application (**Sign-ins > Delete unapplied**).
- CSV exports contain personal data. Do not post them in group chats; delete local copies when done.
- When the Privacy Policy or Terms change, bump `POLICY_VERSION` in `.env` so applicants re-accept.

## Database web UI

mongo-express gives direct read and write access to every collection at `{APP_URL}/db/`, behind its own login. Use it only for things the panel cannot do.

```sh
docker compose -f docker-compose.yml -f docker-compose.dbadmin.yml up -d mongo-express
# when finished:
docker compose -f docker-compose.yml -f docker-compose.dbadmin.yml stop mongo-express
```

It needs `DB_ADMIN_USER`, `DB_ADMIN_PASSWORD`, `DB_ADMIN_COOKIE_SECRET` and `DB_ADMIN_SESSION_SECRET` in `.env`. Back up before editing data by hand ([deployment.md](deployment.md#7-backups)).

## Common admin tasks from the server

```sh
# Reset or create an admin
docker compose exec backend npm run create-admin -- someone@example.com 'a-long-password' "Their Name"

# Sync contributions now
docker compose run --rm backend npm run sync-contributions

# Watch the backend log (OAuth, email, sync)
docker compose logs -f backend
```

See [troubleshooting.md](troubleshooting.md) when something does not work.
