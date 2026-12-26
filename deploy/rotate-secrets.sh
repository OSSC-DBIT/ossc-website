#!/usr/bin/env bash
# Gives one environment new random secrets. Run it by hand ON THE SERVER, as a user who may write
# ossc-website.env. Never from GitHub Actions.
#
#   sudo bash deploy/rotate-secrets.sh <staging|production>
#
# - new JWT_SECRET (signs everyone out) and new DB_ADMIN_* values if they are in use
# - new password for the admin in ADMIN_EMAIL, in the env file and in the running site
# - removes the ngrok settings; the server has its own domain
#
# Values are never printed. Redeploy afterwards: the containers read the file when they start.
# Keys from other services (OAuth, GitHub, email) cannot be generated; the script lists them.
set -Eeuo pipefail
umask 077

readonly DATA_ROOT=${OSSC_DATA_ROOT:-/srv/server-data} # changed only to test this script

die() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

# value <key> <file>: the value without quotes, or nothing
value() {
  local line
  line=$(grep -E "^$1=" "$2" | tail -n 1) || true
  line=${line#*=}
  line=${line%$'\r'}
  line=${line#[\"\']}
  printf '%s' "${line%[\"\']}"
}

random() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }

[[ -z ${GITHUB_ACTIONS:-} ]] || die 'Run this on the server by hand, not from GitHub Actions'
[[ $# -eq 1 ]] || die 'Usage: rotate-secrets.sh <staging|production>'
case $1 in
  staging) project=ossc-website-staging other=production url=https://ossc-staging.ossc-dbit.org.in ;;
  production) project=ossc-website-prod other=staging url=https://ossc-dbit.org.in ;;
  *) die 'The environment must be staging or production' ;;
esac
env_file=$DATA_ROOT/$1/ossc-website/ossc-website.env
other_file=$DATA_ROOT/$other/ossc-website/ossc-website.env
[[ -r $env_file && -w $env_file && -w ${env_file%/*} ]] || die "Cannot change $env_file (use sudo)"

declare -A new=([JWT_SECRET]=$(random 48))
for key in DB_ADMIN_PASSWORD DB_ADMIN_COOKIE_SECRET DB_ADMIN_SESSION_SECRET; do
  if [[ -n $(value "$key" "$env_file") ]]; then new[$key]=$(random 24); fi
done
email=$(value ADMIN_EMAIL "$env_file")
if [[ -n $email ]]; then new[ADMIN_PASSWORD]=$(random 12); fi

# cp -p keeps the owner and permissions, so the runner can still read the file.
tmp=$env_file.tmp
trap 'rm -f "$tmp"' EXIT
cp -p "$env_file" "$tmp"
{
  while IFS= read -r line || [[ -n $line ]]; do
    line=${line%$'\r'}
    key=${line%%=*}
    if [[ $line == NGROK_*=* || ($line == *=* && -n $key && -n ${new[$key]:-}) ]]; then continue; fi
    printf '%s\n' "$line"
  done < "$env_file"
  for key in "${!new[@]}"; do printf '%s=%s\n' "$key" "${new[$key]}"; done
} > "$tmp"

# ADMIN_PASSWORD only creates the first admin, so an existing one is changed in the database.
# The values go through stdin: arguments would be visible in the process list.
if [[ -n $email ]]; then
  backend=$(docker ps -q --filter "label=com.docker.compose.project=$project" --filter label=com.docker.compose.service=backend)
  if [[ -z $backend ]]; then
    die 'The backend is not running, so the admin password cannot be changed. Nothing was changed.'
  fi
  # shellcheck disable=SC2016
  result=$(printf '%s\n%s\n' "$email" "${new[ADMIN_PASSWORD]}" | docker exec -i "$backend" node --input-type=module -e '
    import { readFileSync } from "node:fs";
    import mongoose from "mongoose";
    const { Admin } = await import("/app/src/models/Admin.js");
    const [email, password] = readFileSync(0, "utf8").split("\n");
    await mongoose.connect(process.env.MONGO_URI);
    const admin = await Admin.findOne({ email: email.toLowerCase() });
    if (admin) { await admin.setPassword(password); await admin.save(); }
    console.log(admin ? "changed" : "missing");
    await mongoose.disconnect();
  ' 2> /dev/null) || die 'Could not change the admin password. The env file was not changed.'
fi

mv -f "$tmp" "$env_file"
echo "New values for $1: ${!new[*]}"
case ${result:-} in
  changed) echo "The password of the admin in ADMIN_EMAIL was changed. Read it from ADMIN_PASSWORD in the env file, sign in, change it, then remove that line." ;;
  missing) echo 'Note: no admin has the address in ADMIN_EMAIL, so no existing password was changed.' ;;
esac

[[ $(value APP_URL "$env_file") == "$url" ]] || echo "Check: APP_URL should be $url"
[[ $(value COOKIE_SECURE "$env_file") == true ]] || echo 'Check: COOKIE_SECURE should be true'

echo 'Replace these yourself, in the console of each service:'
for key in GITHUB_TOKEN GOOGLE_CLIENT_SECRET GITHUB_OAUTH_CLIENT_SECRET LINKEDIN_CLIENT_SECRET RESEND_API_KEY SMTP_PASS; do
  current=$(value "$key" "$env_file")
  if [[ -z $current ]]; then
    echo "  $key: not set"
  elif [[ -r $other_file && $current == "$(value "$key" "$other_file")" ]]; then
    echo "  $key: set, same value as $other"
  else
    echo "  $key: set"
  fi
done
echo 'Now redeploy this environment, so that the new values are used.'
