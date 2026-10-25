# Deploying on your own server

This guide sets up the site on a Linux server you control (a college server, a VPS, or a spare machine), from a fresh install to a running site. For pointing a domain at it and turning on HTTPS, continue with [domain.md](domain.md).

## 1. Server requirements

| | Minimum | Recommended |
| --- | --- | --- |
| OS | Any 64-bit Linux with Docker | Ubuntu Server 24.04 LTS |
| CPU / RAM | 2 vCPU, 2 GB | 2 vCPU, 4 GB |
| Disk | 10 GB free | 20 GB SSD |
| Network | Ports 80 and 443 reachable from the internet (for a public site) | A static public IP |

The stack is five containers: nginx, the Next.js frontend, the Express backend, MongoDB and Redis. Only nginx publishes a port.

## 2. Prepare the server

Log in over SSH as a user with `sudo`.

```sh
sudo apt update && sudo apt -y upgrade
sudo timedatectl set-timezone Asia/Kolkata
```

### Install Docker Engine and the Compose plugin

Use Docker's official repository (the `docker.io` package in Ubuntu is often old). The commands below follow https://docs.docker.com/engine/install/ubuntu/; check that page if anything fails.

```sh
sudo apt -y install ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"     # log out and back in after this
docker compose version              # should print v2.x or newer
```

### Firewall

Allow SSH and web traffic only. MongoDB and Redis are never exposed: they live on Docker's internal network.

```sh
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Docker writes its own iptables rules for published ports and can bypass ufw. That is why every port except nginx's is kept off the host in the compose files. Do not add `ports:` to `mongo`, `redis` or `backend`.

## 3. Get the code

```sh
sudo mkdir -p /opt/ossc && sudo chown "$USER" /opt/ossc
git clone https://github.com/OSSC-DBIT/ossc-website.git /opt/ossc/ossc-website
cd /opt/ossc/ossc-website
```

## 4. Configure `.env`

```sh
cp .env.example .env
chmod 600 .env
nano .env
```

Fill in at least these. Every variable is described in [configuration.md](configuration.md).

| Variable | Value |
| --- | --- |
| `APP_URL` | The public URL, for example `https://ossc.dbit.in`. Use `http://<server-ip>` for a first test. |
| `JWT_SECRET` | 48 random bytes: `openssl rand -base64 48` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin account (password of 10+ characters). |
| `GITHUB_TOKEN` | A GitHub token with `read:org` (see [configuration.md](configuration.md#github)). |
| `RESEND_API_KEY` and/or `SMTP_*` | Email for decisions: Resend is used first, SMTP as the fallback. |
| One OAuth provider | `GOOGLE_*`, `GITHUB_OAUTH_*` or `LINKEDIN_*`, see [configuration.md](configuration.md#applicant-sign-in-oauth). |
| `COOKIE_SECURE` | `false` until HTTPS works, then `true`. |

## 5. Start the stack

```sh
docker compose up -d --build
docker compose ps
```

The first build takes a few minutes. After it finishes, every service should show `healthy`. Open `http://<server-ip>/` to see the site and `http://<server-ip>/admin` to sign in.

On first start the backend creates the admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD` (only when no admin exists). Sign in, change the password under **Admins & account**, then remove `ADMIN_PASSWORD` from `.env`.

Load the member contributions for the OSS page once (it then runs every 12 hours):

```sh
docker compose run --rm backend npm run sync-contributions
```

Over plain HTTP with `COOKIE_SECURE=false` everything works, but logins travel unencrypted. Set up HTTPS before real applicants use the site: [domain.md](domain.md).

## 6. Start on boot

Every service has `restart: unless-stopped`, and Docker starts on boot by default (`sudo systemctl is-enabled docker` should print `enabled`). After a reboot the site comes back on its own. Nothing else is needed.

## 7. Backups

All content (settings, members, events, applications, admins) is in the `mongo-data` volume. Uploaded images are in the `uploads` volume. Redis only holds caches and rate-limit counters and is safe to lose.

Create a backup script at `/opt/ossc/backup.sh`:

```sh
#!/bin/sh
set -eu
cd /opt/ossc/ossc-website
mkdir -p /opt/ossc/backups
stamp=$(date +%F)
docker compose exec -T mongo mongodump --archive --db ossc > "/opt/ossc/backups/ossc-$stamp.archive"
docker run --rm -v ossc-website_uploads:/data:ro -v /opt/ossc/backups:/out alpine tar czf "/out/uploads-$stamp.tgz" -C /data .
# Keep 30 days.
find /opt/ossc/backups -type f -mtime +30 -delete
```

```sh
chmod +x /opt/ossc/backup.sh
( crontab -l 2>/dev/null; echo "30 2 * * * /opt/ossc/backup.sh" ) | crontab -
```

The volume name is `<folder>_uploads`; check with `docker volume ls` if you cloned into a different folder. Copy backups off the server as well (another machine, cloud storage): a backup on the same disk does not survive a disk failure. Backups contain applicants' personal data, so keep them private.

Restore:

```sh
docker compose exec -T mongo mongorestore --archive --drop < /opt/ossc/backups/ossc-YYYY-MM-DD.archive
docker run --rm -v ossc-website_uploads:/data -v /opt/ossc/backups:/in alpine tar xzf /in/uploads-YYYY-MM-DD.tgz -C /data
```

## 8. Updating

```sh
cd /opt/ossc/ossc-website
/opt/ossc/backup.sh          # back up first
git pull
docker compose up -d --build
docker compose ps
```

nginx re-resolves container addresses, so recreated containers are picked up without restarting it. During the rebuild visitors see a short "Back in a moment" page that retries by itself.

If you use overlays (proxy, database UI), pass the same `-f` files every time, for example `docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d --build`. A shell alias saves typing:

```sh
echo "alias dc='docker compose -f docker-compose.yml -f docker-compose.proxy.yml'" >> ~/.bashrc
```

## 9. Logs and monitoring

```sh
docker compose logs -f backend          # API, OAuth, email, contribution sync
docker compose logs -f nginx            # requests
docker compose logs --since 1h frontend
```

Docker keeps logs with the default `json-file` driver. To cap their size, add to `/etc/docker/daemon.json` and restart Docker:

```json
{ "log-driver": "json-file", "log-opts": { "max-size": "20m", "max-file": "5" } }
```

The admin dashboard has a **System status** card that shows recruitment, sign-in providers, SMTP, Redis and GitHub at a glance.

## 10. Optional services

| Overlay | What it does | Guide |
| --- | --- | --- |
| `docker-compose.proxy.yml` | Binds nginx to localhost for a TLS proxy on the host | [domain.md](domain.md) |
| `docker-compose.ngrok.yml` | Temporary public HTTPS URL without a domain | [domain.md](domain.md#no-domain-yet-ngrok) |
| `docker-compose.dbadmin.yml` | mongo-express database UI at `/db/` | [operations.md](operations.md#database-web-ui) |
| `docker-compose.mail-test.yml` | Mailpit catching all email, for testing only | [development.md](development.md#end-to-end-test) |

Next: [Configure your domain and HTTPS](domain.md).
