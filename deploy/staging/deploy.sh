#!/bin/sh
# Deploy the Commando frontend staging stack from the release this script lives in.
#   CI:     .github/workflows/staging.yml runs deploy/ci-upload.sh staging, which runs this.
#   Manual: on staging-1, deploy/staging/deploy.sh <sha>
set -eu

SHA="${1:-unknown}"
cd "$(dirname "$0")"
docker network inspect commando-staging >/dev/null 2>&1 || docker network create commando-staging >/dev/null

echo "Deploying Commando frontend staging @ $SHA"
nice -n 10 docker compose build frontend
docker compose up -d --no-build --wait --wait-timeout 300 frontend

docker image prune -f >/dev/null
docker builder prune -f --keep-storage 3gb >/dev/null
for d in $(ls -1dt "$HOME"/commando-frontend-staging/releases/*/ 2>/dev/null | tail -n +6); do rm -rf "$d"; done
echo "Commando frontend staging deploy OK"
