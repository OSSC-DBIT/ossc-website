# Domain and HTTPS

How to serve the site on a domain you already have (for example the college domain `dbit.in`, or a club domain), with HTTPS. Do the [server setup](deployment.md) first.

## Overview

1. Pick the address: a subdomain like `ossc.dbit.in` (recommended) or a whole domain like `osscdbit.org`.
2. Point DNS at the server.
3. Put HTTPS in front of nginx (option A, B or C below).
4. Update `.env` (`APP_URL`, `COOKIE_SECURE`) and the OAuth callback URLs.

## 1. DNS records

In the DNS panel of whoever manages the domain (for a college domain this is usually the IT department; send them this section), add:

| Type | Name | Value | TTL |
| --- | --- | --- | --- |
| `A` | `ossc` (or `@` for the whole domain) | The server's public IPv4 | 3600 |
| `AAAA` | `ossc` | The server's public IPv6, only if it has one | 3600 |

If the club site should also answer on `www`, add `CNAME www.ossc -> ossc.dbit.in` (or `www -> osscdbit.org`).

Do not add an `AAAA` record unless IPv6 actually reaches the server: browsers that prefer IPv6 would fail to connect.

Check propagation from your own machine:

```sh
nslookup ossc.dbit.in
# or
dig +short ossc.dbit.in
```

It must print the server's IP before you continue. Changes can take from a few minutes to the TTL of the old record.

### The server is behind the college network (no public IP of its own)

If the server sits on a private address (`10.x`, `172.16-31.x`, `192.168.x`), the IT department must forward ports 80 and 443 from the college's public IP to the server (port forwarding or a DMZ rule on the campus firewall), and the `A` record points to that public IP. If that is not possible, use a tunnel instead: [Cloudflare Tunnel](#option-c-cloudflare) or [ngrok](#no-domain-yet-ngrok).

## 2. HTTPS

Pick one option.

### Option A: Caddy on the host (recommended)

Caddy gets and renews Let's Encrypt certificates automatically. The containers keep running unchanged; Caddy forwards to nginx on localhost.

1. In `.env`, move nginx off the public ports:

   ```sh
   HTTP_PORT=8080
   ```

2. Start the stack with the proxy overlay, which binds nginx to `127.0.0.1:8080` only:

   ```sh
   docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d
   ```

3. Install Caddy (official instructions: https://caddyserver.com/docs/install#debian-ubuntu-raspbian):

   ```sh
   sudo apt -y install debian-keyring debian-archive-keyring apt-transport-https curl
   curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
   curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
   sudo apt update && sudo apt -y install caddy
   ```

4. Replace `/etc/caddy/Caddyfile` with:

   ```caddy
   ossc.dbit.in {
       encode gzip
       reverse_proxy 127.0.0.1:8080
   }

   # Optional: send www to the main address.
   www.ossc.dbit.in {
       redir https://ossc.dbit.in{uri} permanent
   }
   ```

5. Reload and check:

   ```sh
   sudo systemctl reload caddy
   sudo journalctl -u caddy --since "5 min ago"     # look for "certificate obtained successfully"
   curl -I https://ossc.dbit.in
   ```

Ports 80 and 443 must be open to the internet for the certificate challenge. Caddy also redirects HTTP to HTTPS on its own.

Caddy sends the visitor's IP in `X-Forwarded-For`. nginx trusts that header only from private addresses (the Docker gateway), so rate limiting sees real visitor IPs and outsiders cannot spoof them.

### Option B: certbot and host nginx

If the server already runs nginx for other sites, add a server block instead of Caddy. Use `HTTP_PORT=8080` and `docker-compose.proxy.yml` as in option A, then:

```nginx
# /etc/nginx/sites-available/ossc
server {
    listen 80;
    server_name ossc.dbit.in;
    client_max_body_size 6m;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```sh
sudo ln -s /etc/nginx/sites-available/ossc /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt -y install certbot python3-certbot-nginx
sudo certbot --nginx -d ossc.dbit.in --redirect
```

certbot adds the `listen 443 ssl` block and a renewal timer (`systemctl list-timers | grep certbot`).

### Option C: Cloudflare

If the domain's DNS is on Cloudflare:

- **Proxied record (orange cloud):** set SSL/TLS mode to **Full (strict)** and use option A or B on the server, so the link from Cloudflare to the server is encrypted too. Do not use "Flexible": it sends traffic to your server unencrypted.
- **Cloudflare Tunnel:** works without a public IP or open ports. Install `cloudflared`, create a tunnel for `ossc.dbit.in`, and point it at `http://localhost:8080` (with `docker-compose.proxy.yml`). See https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/.

With Cloudflare in front, nginx sees Cloudflare's IPs, so per-IP rate limits apply per Cloudflare edge rather than per visitor. That is acceptable for a club site; for exact visitor IPs add Cloudflare's ranges to `set_real_ip_from` in `nginx/conf.d/ossc.conf` with `real_ip_header CF-Connecting-IP`.

## 3. Update the configuration

In `.env`:

```sh
APP_URL=https://ossc.dbit.in
COOKIE_SECURE=true
```

`APP_URL` must match the address in the browser exactly (scheme and host, no trailing slash). It is used for the OAuth callbacks, links in emails, and the origin check on write requests. `COOKIE_SECURE=true` makes sign-in cookies HTTPS-only and turns on HSTS.

Recreate the containers that read them:

```sh
docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d backend frontend
```

## 4. Update the OAuth apps

Each provider only redirects back to callback URLs registered with it. Add the new ones (keep the old ones until you have tested):

| Provider | Where | Callback URL |
| --- | --- | --- |
| Google | Google Cloud Console > APIs & Services > Credentials > your OAuth client | `https://ossc.dbit.in/api/apply/oauth/google/callback` |
| GitHub | GitHub > Settings > Developer settings > OAuth Apps > your app (only one callback per app: replace it) | `https://ossc.dbit.in/api/apply/oauth/github/callback` |
| LinkedIn | LinkedIn Developers > your app > Auth > Authorized redirect URLs | `https://ossc.dbit.in/api/apply/oauth/linkedin/callback` |

Also update the app's homepage / authorized JavaScript origin to `https://ossc.dbit.in` where the provider asks for one. For a GitHub OAuth app owned by the club, create it under the organization (Organization settings > Developer settings > OAuth Apps) so it does not depend on one person's account.

Check that each provider accepts the client ID and callback:

```sh
node scripts/check-oauth.mjs https://ossc.dbit.in
```

## 5. Verify

- `https://ossc.dbit.in` loads with a valid certificate, and `http://` redirects to `https://`.
- `/admin` sign-in works, and you stay signed in after a reload (if not, `COOKIE_SECURE` and `APP_URL` do not match the address).
- On `/apply`, each sign-in button reaches the provider and returns to the site.
- Admin dashboard > System status shows everything green.

## Moving from ngrok to the domain

1. Stop using the ngrok overlay: `docker compose -f docker-compose.yml -f docker-compose.ngrok.yml down ngrok` (or just leave it out of the `-f` list on the next `up`).
2. Follow steps 1 to 5 above.
3. Remove `NGROK_AUTHTOKEN` and `NGROK_URL` from `.env` once the domain works, and delete the ngrok callback URLs from the OAuth apps.

Data is not affected: it stays in the Docker volumes.

## No domain yet: ngrok

ngrok gives the stack a public HTTPS address without DNS or open ports. On the free plan that is one fixed dev domain per account.

```sh
# .env
NGROK_AUTHTOKEN=...                           # dashboard.ngrok.com > Your Authtoken
NGROK_URL=https://your-name.ngrok-free.dev    # dashboard.ngrok.com > Domains
APP_URL=https://your-name.ngrok-free.dev
COOKIE_SECURE=true
```

```sh
docker compose -f docker-compose.yml -f docker-compose.ngrok.yml up -d
```

nginx is bound to localhost, so the site is only reachable through ngrok. Register `https://your-name.ngrok-free.dev/api/apply/oauth/<provider>/callback` with each provider. Free-plan limits: visitors see an ngrok warning page once every 7 days, and usage is capped at 20,000 requests and 1 GB a month.
