#!/usr/bin/env bash
# Renders the AASA with the real team ID and stages it into the site's
# public/ well-known directory. Usage: deploy-aasa.sh <TEAMID>
set -euo pipefail
TEAM="$1"
root="$(cd "$(dirname "$0")/../.." && pwd)"
mkdir -p "$root/packages/frontend/public/.well-known"
sed "s/TEAMID/$TEAM/g" "$root/ios/asa/apple-app-site-association.json" \
  > "$root/packages/frontend/public/.well-known/apple-app-site-association"
echo "staged: packages/frontend/public/.well-known/apple-app-site-association (team $TEAM)"
echo "next: commit, build, and deploy Pages; then add the associated-domains entitlement."
