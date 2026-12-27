# Changelog

What changed on the live site, newest first. Every merge to `main` is a release; the pull requests have the details.

## 2026-12-26

The first releases through automatic deploys.

### Recruitment

- A **members drive and a core team drive can run at the same time**, each with its own switch, closing time and form. People can apply to both. ([#6](https://github.com/OSSC-DBIT/ossc-website/pull/6))
- **Drives** keep past applications and their statistics. Deleting a past drive's applications keeps the numbers. ([#2](https://github.com/OSSC-DBIT/ossc-website/pull/2))
- **Core team drives** ask for a position and past work, and send interview emails instead of test emails. (#2)
- Separate emails for **Accepted** (may write the test) and **Selected** (welcome). (#2)
- **Block** people from applying, also through another account with the same details. (#2)
- Applicants must **accept the Terms and Privacy Policy before signing in**. The date and version are stored. (#6)

### Admin panel

- **Mail**: write to applicants, admins or any email address. (#2, #6)
- Sign in with **Google, GitHub or LinkedIn**. (#2)
- **Projects > Add from GitHub** turns a repository into a club project, optionally on the home page. (#6)
- A record of admin changes and exports. (#2)

### Public site

- New logo, **Faculty leads**, every core member on the home page, and a link to the [OSSC Journal](https://blog.ossc-dbit.org.in). (#2)
- **Search engines and AI assistants**: sitemap, `robots.txt`, `llms.txt`, structured data, page titles, and the FAQ on the home page. ([#4](https://github.com/OSSC-DBIT/ossc-website/pull/4))
- The home page always says **Apply**, also between drives. (#6)
- Fixed cards running off the screen on phones on the Open Source page. (#6)
- Fixed event pages crashing on a malformed registration link. (#6)

### Running the site

- **Automatic deploys**: `dev` to staging, `main` to production, with a backup before each deploy and a rollback when one fails. ([#1](https://github.com/OSSC-DBIT/ossc-website/pull/1))
- `deploy/rotate-secrets.sh` gives an environment new secrets, on the server. (#1)
- Staging stays out of search results, and `www` redirects to the main address. (#4)

### Upgrading

- The database upgrades itself on first start. Take a backup first if you do not use the deploy script.
- **Rolling back to before #6** shows only the members drive, because older versions do not know about a second one.
