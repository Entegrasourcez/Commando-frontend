#!/usr/bin/env bash
# Runs ON THE SERVER from inside an uploaded release: ~/commando-frontend/releases/<sha>/deploy/docker/deploy.sh
#
#   deploy.sh <sha>
#
# Builds the new image (the running container keeps serving meanwhile), starts it, health-checks
# it, and puts the previous image back if the check fails.
#   ~/commando/shared/tag-frontend           image tag of the last healthy deploy
#   ~/commando-frontend/releases/<sha>/      uploaded source (build context), newest 5 kept
set -euo pipefail

SHA="${1:?usage: deploy.sh <sha>}"
COMMANDO_HOME="${COMMANDO_HOME:-$HOME/commando}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export FRONTEND_PORT="${FRONTEND_PORT:-3002}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"
TAG="$(printf '%s' "$SHA" | tr -c 'A-Za-z0-9_.-' '-' | cut -c1-40)"
export TAG
compose() { docker compose -f "$HERE/docker-compose.yml" "$@"; }

mkdir -p "$COMMANDO_HOME/shared"
docker network inspect commando >/dev/null 2>&1 || docker network create commando >/dev/null

echo "==> build frontend (tag $TAG)"
compose build frontend

PREV="$(cat "$COMMANDO_HOME/shared/tag-frontend" 2>/dev/null || true)"
rollback() {
  echo "!! health check failed, rolling back" >&2
  compose logs --tail=60 frontend >&2 || true
  if [ -n "$PREV" ]; then TAG="$PREV" compose up -d --no-build frontend || true; fi
  exit 1
}
compose up -d --no-build frontend || rollback

url="http://127.0.0.1:$FRONTEND_PORT/"; ok=0
for _ in $(seq 1 $((HEALTH_TIMEOUT / 3))); do
  if curl -fsS -o /dev/null "$url" 2>/dev/null; then ok=1; break; fi
  sleep 3
done
[ "$ok" = 1 ] || rollback
echo "healthy: frontend ($url)"
echo "$TAG" > "$COMMANDO_HOME/shared/tag-frontend"

docker images commando-frontend --format '{{.Tag}}' | tail -n +6 | while read -r t; do
  case "$t" in "$TAG"|"$PREV") ;; *) docker rmi "commando-frontend:$t" >/dev/null 2>&1 || true ;; esac
done
docker builder prune -f --filter until=168h >/dev/null 2>&1 || true
for d in $(ls -1dt "$HOME"/commando-frontend/releases/*/ 2>/dev/null | tail -n +6); do rm -rf "$d"; done
echo "Deployed commando frontend @ $SHA"
