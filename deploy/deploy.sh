#!/usr/bin/env bash
# Deploys one commit to this server. Called by .github/workflows/deploy.yml:
#
#   bash deploy/deploy.sh <staging|production> <full commit SHA>
#
# Builds the images, backs up the data, switches the containers and checks them. If anything fails
# after the switch started, the previous version is started again and the script exits 1.
#
# The Actions log is public: never print the env file, `docker compose config` or container logs.
# Never add `down -v` or a prune command: they delete data, and other apps share this server.
set -Eeuo pipefail
umask 077

readonly KEEP_BACKUPS=14
readonly KEEP_IMAGES=5
readonly DATA_ROOT=${OSSC_DATA_ROOT:-/srv/server-data} # changed only to test this script

log() { printf '\n==> %s\n' "$*"; }
die() {
  printf '::error::%s\n' "$*" >&2
  exit 1
}

# compose <image tag> <base compose file> <arguments...>
compose() {
  local tag=$1 base=$2
  shift 2
  IMAGE_TAG=$tag docker compose -p "$PROJECT" --project-directory "$REPO" \
    --env-file "$ENV_FILE" -f "$base" -f "$OVERLAY" "$@"
}

read_state() {
  local value=''
  if [[ -r $1 ]]; then value=$(tr -d '[:space:]' < "$1"); fi
  if [[ $value =~ ^[0-9a-f]{40}$ ]]; then printf '%s' "$value"; fi
}

write_state() {
  printf '%s\n' "$2" > "$1.tmp"
  mv -f "$1.tmp" "$1"
}

# The site must answer through nginx on its local port: API (with database and Redis) and pages.
healthy() {
  local attempt health
  for attempt in {1..20}; do
    health=$(curl -fsS --max-time 5 "http://127.0.0.1:$PORT/api/health" 2> /dev/null)
    if [[ $health == *'"ok":true'* ]] &&
      curl -fsS --max-time 10 -o /dev/null "http://127.0.0.1:$PORT/" 2> /dev/null; then
      return 0
    fi
    ((attempt == 20)) || sleep 3
  done
  return 1
}

runs_tag() {
  local service id image
  for service in backend frontend; do
    id=$(compose "$1" "$2" ps -q "$service") || return 1
    [[ -n $id ]] || return 1
    image=$(docker inspect --format '{{.Config.Image}}' "$id") || return 1
    [[ $image == *":$1" ]] || return 1
  done
}

# start <image tag> <base compose file>
start() {
  compose "$1" "$2" up -d --no-build --wait --wait-timeout 240 || return 1
  # nginx does not notice changed files by itself.
  compose "$1" "$2" exec -T nginx nginx -t || return 1
  compose "$1" "$2" exec -T nginx nginx -s reload || return 1
  healthy && runs_tag "$1" "$2"
}

backup() {
  local stamp mongo backend
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  mongo=$(compose "$SHA" "$BASE" ps -q --status running mongo)
  if [[ -z $mongo ]]; then
    [[ -z $PREVIOUS ]] || die 'MongoDB is not running, so there is no way to back up. Nothing was changed.'
    echo 'First deploy: nothing to back up.'
    return
  fi
  docker exec "$mongo" mongodump --quiet --db ossc --archive --gzip > "$BACKUPS/ossc-website-db-$stamp.archive.gz.tmp"
  [[ -s $BACKUPS/ossc-website-db-$stamp.archive.gz.tmp ]] || die 'The database backup is empty. Nothing was changed.'
  mv "$BACKUPS/ossc-website-db-$stamp.archive.gz.tmp" "$BACKUPS/ossc-website-db-$stamp.archive.gz"

  backend=$(compose "$SHA" "$BASE" ps -q --status running backend)
  if [[ -n $backend ]]; then
    docker exec "$backend" tar czf - -C /app/uploads . > "$BACKUPS/ossc-website-uploads-$stamp.tgz.tmp"
    mv "$BACKUPS/ossc-website-uploads-$stamp.tgz.tmp" "$BACKUPS/ossc-website-uploads-$stamp.tgz"
  fi
  echo "Saved backup $stamp"
}

# Files are overwritten in place: replacing the directory would detach it from the container.
# Files that exist only on the server are left alone.
install_nginx() {
  rm -rf "$STATE/nginx.previous"
  mkdir "$STATE/nginx.previous"
  cp -R "$NGINX_LIVE/." "$STATE/nginx.previous/"
  local file target
  for file in "$REPO"/nginx/conf.d/*.conf; do
    target=$NGINX_LIVE/${file##*/}
    if [[ ! -e $target ]]; then install -m 644 /dev/null "$target"; fi
    cat "$file" > "$target"
  done
}

restore_nginx() {
  local file name
  for file in "$REPO"/nginx/conf.d/*.conf; do
    name=${file##*/}
    if [[ -f $STATE/nginx.previous/$name ]]; then
      cat "$STATE/nginx.previous/$name" > "$NGINX_LIVE/$name"
    else
      rm -f "$NGINX_LIVE/$name"
    fi
  done
}

# Runs on every exit, also when the job is cancelled.
finish() {
  local code=$?
  trap - EXIT
  trap '' INT TERM HUP
  set +e
  if [[ $SWITCHING == yes ]]; then
    printf '::error::Deploying %s failed.\n' "$SHA"
    compose "$SHA" "$BASE" ps --format 'table {{.Service}}\t{{.Status}}'
    code=1
    restore_nginx
    if [[ -z $PREVIOUS ]]; then
      echo '::error::There is no earlier version to go back to. The site may be down.'
    else
      log "Rolling back to $PREVIOUS"
      local base=$BASE
      if [[ -f $STATE/docker-compose.current.yml ]]; then base=$STATE/docker-compose.current.yml; fi
      if start "$PREVIOUS" "$base"; then
        echo "Rolled back: $PREVIOUS is running again. The database was not changed back; see docs/deployment.md."
      else
        echo '::error::The rollback failed too. The site may be down: check the containers on the server.'
      fi
    fi
  fi
  rm -f "$REPO/.env" "$BACKUPS"/ossc-website-*.tmp
  exit "$code"
}

prune_backups() {
  local pattern file
  for pattern in 'ossc-website-db-*.archive.gz' 'ossc-website-uploads-*.tgz'; do
    # The names contain the time, so sorting by name sorts by age.
    find "$BACKUPS" -maxdepth 1 -type f -name "$pattern" | sort -r | tail -n "+$((KEEP_BACKUPS + 1))" |
      while IFS= read -r file; do rm -f -- "$file"; done
  done
}

prune_images() {
  local image repository tag kept keep=' ' state
  # Never remove what either environment runs or would roll back to.
  for state in "$DATA_ROOT"/{staging,production}/ossc-website/state/{current,previous}; do
    keep+="$(read_state "$state") "
  done
  for image in "${APP_IMAGES[@]}"; do
    repository=${image%:*}
    kept=0
    while IFS= read -r tag; do
      [[ $tag =~ ^[0-9a-f]{40}$ ]] || continue
      kept=$((kept + 1))
      if ((kept > KEEP_IMAGES)) && [[ $keep != *" $tag "* ]]; then
        docker image rm "$repository:$tag" > /dev/null || true
      fi
    done < <(docker image ls "$repository" --format '{{.Tag}}') # newest first
  done
}

main() {
  [[ $# -eq 2 ]] || die 'Usage: deploy.sh <staging|production> <full commit SHA>'
  ENVIRONMENT=$1
  SHA=$2
  case $ENVIRONMENT in
    staging) PROJECT=ossc-website-staging PORT=8101 ;;
    production) PROJECT=ossc-website-prod PORT=8100 ;;
    *) die 'The environment must be staging or production' ;;
  esac
  [[ $SHA =~ ^[0-9a-f]{40}$ ]] || die 'Pass the full 40-character commit SHA'

  REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
  local app=$DATA_ROOT/$ENVIRONMENT/ossc-website
  BASE=$REPO/docker-compose.yml
  OVERLAY=$app/compose.server.yml
  ENV_FILE=$app/ossc-website.env
  NGINX_LIVE=$app/nginx/conf.d
  BACKUPS=$app/backups
  STATE=$app/state

  local tool path
  for tool in docker git curl flock; do
    command -v "$tool" > /dev/null || die "$tool is not installed"
  done
  [[ $(git -C "$REPO" rev-parse HEAD) == "$SHA" ]] || die 'The checkout is not at the commit to deploy'
  for path in "$OVERLAY" "$ENV_FILE"; do
    [[ -r $path ]] || die "Cannot read $path"
  done
  for path in "$NGINX_LIVE" "$BACKUPS" "$STATE"; do
    [[ -d $path && -w $path ]] || die "Cannot write to $path"
  done

  exec 9> "$STATE/deploy.lock"
  flock -n 9 || die "Another deploy to $ENVIRONMENT is running"

  PREVIOUS=$(read_state "$STATE/current")
  SWITCHING=no
  trap finish EXIT
  trap 'exit 130' INT TERM HUP

  # docker-compose.yml names .env as env_file. A link, so the secrets are not copied; removed on exit.
  ln -sfn "$ENV_FILE" "$REPO/.env"

  # Only image names are read here; the full config has secrets in it.
  local images image nginx_image=''
  images=$(compose "$SHA" "$BASE" config --images) || die 'The compose files are not valid'
  APP_IMAGES=()
  while IFS= read -r image; do
    case $image in
      *":$SHA") APP_IMAGES+=("$image") ;;
      nginx:* | */nginx:*) nginx_image=$image ;;
    esac
  done <<< "$images"
  [[ ${#APP_IMAGES[@]} -eq 2 ]] || die 'compose.server.yml must tag the backend and frontend images with IMAGE_TAG'
  [[ -n $nginx_image ]] || die 'No nginx image in the compose files'

  log "Deploying $SHA to $ENVIRONMENT (running now: ${PREVIOUS:-unknown})"

  if docker image inspect "${APP_IMAGES[@]}" > /dev/null 2>&1; then
    log 'The images of this commit already exist'
  else
    log 'Building images'
    compose "$SHA" "$BASE" build backend frontend || die 'The build failed. Nothing was changed.'
  fi

  log 'Checking the nginx config'
  docker run --rm --add-host backend:127.0.0.1 --add-host frontend:127.0.0.1 \
    -v "$REPO/nginx/conf.d:/etc/nginx/conf.d:ro" "$nginx_image" nginx -t ||
    die 'The nginx config is not valid. Nothing was changed.'

  log 'Backing up'
  backup

  log 'Switching to the new version'
  SWITCHING=yes
  install_nginx
  start "$SHA" "$BASE" || exit 1

  if [[ $PREVIOUS != "$SHA" && -n $PREVIOUS ]]; then write_state "$STATE/previous" "$PREVIOUS"; fi
  cp "$BASE" "$STATE/docker-compose.current.yml"
  write_state "$STATE/current" "$SHA"
  SWITCHING=no
  log "$SHA is running on $ENVIRONMENT"

  # The deploy is done: a problem while cleaning up must not fail it.
  (prune_backups) || echo '::warning::Could not remove old backups'
  (prune_images) || echo '::warning::Could not remove old images'
}

main "$@"
