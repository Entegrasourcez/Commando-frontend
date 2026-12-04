# Releasing the Commando frontend

Commando runs on DigitalOcean (Bangalore) as Docker containers, the same way as wfm, quality,
leadflow and lms. It is two repos deployed separately: this one (frontend) and commando-backend. On each
server they share a Docker network (`commando` in production, `commando-staging` in staging),
where the frontend proxies `/api` to the backend as `http://backend:4000`. Nothing is open to the
internet: the site goes through a Cloudflare Tunnel to the frontend, and GitHub reaches the
servers over Tailscale (SSH only).

| Branch | Workflow | Server | Site |
|---|---|---|---|
| `release/staging` | `.github/workflows/staging.yml` | `staging-1` (Tailscale `do-staging-1`) | https://commando-staging.salesradar.live |
| `release/prod` | `.github/workflows/release-prod.yml` | `prod-1` (Tailscale `do-prod-1`) | https://commando.salesradar.live |

```bash
git push origin main:release/staging   # deploy staging
git push origin main:release/prod      # deploy production
```

Each job runs on a GitHub-hosted runner, joins Tailscale as `tag:ci`, uploads the tracked source
(`deploy/ci-upload.sh <prod|staging>`) and runs the deploy script on the server, which builds the
image with the repo's `Dockerfile`, starts it, health-checks it and (production) rolls back to
the previous image if the check fails.
