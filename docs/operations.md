# Running the club site (admin guide)

Everything on the public site is managed from the admin panel at `/admin`. Sign in with Google, GitHub or LinkedIn, or with your admin email and password. A provider account works when its verified email is an admin's email, or when you connected it in **Admins & account**.

## Panel sections

| Section | What you do there |
| --- | --- |
| **Dashboard** | Counts of applications, events, members and projects; system status (recruitment, sign-in providers, email, captcha, Redis, GitHub); upcoming events and latest applications. |
| **Insights** | Charts for applications per day, status, years, branches, languages, connected profiles and coding profiles. Every chart follows the filters. |
| **Applications** | Review applications, filter, export CSV, set status. |
| **Drives** | Start, rename and end recruitment drives, compare their numbers, export or delete past applications. |
| **Blocked** | People who cannot apply. |
| **Mail** | Write to applicants, admins or any email address, and see what was sent. |
| **Sign-ins** | Everyone who signed in on `/apply`, including people who never submitted. Export, delete one person's data, or purge sign-ins without an application. |
| **Contributors** | GitHub users tracked for the OSS page. Hide or show people, add extra users, start a sync. |
| **Events** | Create and edit events (date, place, online/offline, registration link, cover image). |
| **Members** | People on the Members page: photo, name, role, group, GitHub, LinkedIn, website, bio. |
| **Projects** | Club projects on the OSS page. Add them from GitHub with one click, and mark the ones for the home page. |
| **Site content** | Club name, hero, about, mission, vision, stats, tracks, FAQ, achievements, social links, and the switch and closing time of each drive. |
| **Admins & account** | Connect Google, GitHub or LinkedIn for sign-in, change your password (signs out your other devices), add or remove admins, see recent admin activity. |

On a phone, open the menu with the button at the top right. Tables become cards on small screens.

## Recruitment drive

1. **Drives > Start a new drive**: give it a name. Earlier applications are kept, and everyone who was not selected can apply again. Then in **Site content > Recruitment** switch applications on and, optionally, set the closing time (IST). The home page and `/apply` show the state immediately.
   Choose **Core team** instead of **New members** to recruit for core team positions: the form then asks for a position and past work, current members can apply, and the emails talk about an interview. A members drive and a core team drive can run at the same time: each has its own switch and closing time, and people can apply to both. Starting a drive ends the current one of the same kind; **End drive** ends the core team one.
2. Applicants accept the Terms and Privacy Policy, sign in with Google, GitHub or LinkedIn, connect GitHub and/or LinkedIn (at least one is required), fill in the form, accept the Privacy Policy and Terms, complete the captcha and submit. They can edit until a reviewer decides, and withdraw at any time.
3. **Applications**: filter by year, branch, section, entry type, profiles, languages, coding profiles and dates. Open an application to read it.
4. Set the status to **Under review** while you shortlist. Each decision sends one email:
   - **Accepted (test)**: they can write the screening test, with the date, time, venue and note you enter. The details stay filled in for the next person.
   - **Selected**: after the test, welcomes them to the club.
   - **Rejected**: can include feedback and the next test date.

   A decision is final for the drive, even if the applicant withdraws. If the email fails, open the application and use **Send decision email**.
5. **Export CSV** for offline work. Exports respect the current filters.
6. After the drive, switch applications off. Add the confirmed people under **Members**.

**Past drives** stay under **Drives** with their numbers. Open one in Applications or Insights, or export its CSV. Both pages start on the current drive; pick another one, or **All drives**, at the top. **Delete applications** on a past drive removes the personal data and keeps the statistics.

**Blocking**: use **Block** in an application, the block button in **Sign-ins**, or **Blocked > Block someone** for typed-in details. A blocked person can sign in but cannot submit or edit, also not from another account sharing an email, USN, phone or linked account. They never see the reason. Remove a block under **Blocked**.

Rules enforced on every application (ported from the previous club site): VTU USN format with college code `1DB`, admission year matching the academic year and lateral entry, branch code, registration numbers for 1st years and lateral 2nd years, and one application per email, USN and phone.

## Mail

**Mail** sends a message to applicants (by drive and status), people who signed in but never applied, all admins, or **Any email address**: anyone, also people who never used the site. Core members have no email address on the site, so type theirs.

- `{name}` becomes the person's first name. Use **Preview** and **Send test** first.
- Everyone gets a separate email. Sending runs in the background, about two a second, and continues after a restart.
- After five failures in a row it stops. Fix the cause, open the message and choose **Send to the remaining**.
- Mail providers have daily limits (a normal Gmail account allows about 500 a day).
- The logo in every email is `backend/src/assets/logo.jpg`; it is embedded, so it does not depend on the site being reachable.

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
- **Club projects**: projects marked **Featured on home page**, up to six. In **Projects > Add from GitHub**, turn a repository of the organization into a club project with one click, with or without the home page.
- **Events**: the next three upcoming events, or an empty state with the Discord link.

Changes appear on the next page load; there is no publish step.

## Search engines and AI assistants

The site writes its own `/sitemap.xml`, `/robots.txt` and `/llms.txt` (a summary for AI assistants), and structured data for the club, the FAQ and events. All of it comes from **Site content** and **Events**, so better content there means better search results:

- **FAQ**: write questions the way students search ("Is there a coding club at DBIT?") and answer in one or two sentences. They appear on the home page.
- **Events**: always fill in the summary, location and cover image.

Set up once: add `ossc-dbit.org.in` in [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters), and submit `https://ossc-dbit.org.in/sitemap.xml` in both. Staging is kept out of search by nginx.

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
