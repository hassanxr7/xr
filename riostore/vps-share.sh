#!/usr/bin/env bash
# Sends the code that was changed directly on this server to GitHub (branch "vps-live") so it can be merged
# with the main Rio Store code. The running site is not touched.
# Run from the server:  cd /opt/xr && git fetch -q origin claude/laughing-lamport-69quj3 && bash <(git show FETCH_HEAD:riostore/vps-share.sh)
set -euo pipefail
cd /opt/xr

ts=$(date +%F-%H%M)
tar czf "/root/riostore-backup-$ts.tgz" --exclude=riostore/apps/web/node_modules --exclude=riostore/apps/web/.next riostore
echo "1/4 Backup kaydsan: /root/riostore-backup-$ts.tgz"

if [ "$(git rev-parse --abbrev-ref HEAD)" != "vps-live" ]; then
  git switch -q -c vps-live 2>/dev/null || git switch -q vps-live
fi
git add -A riostore
git -c user.name="Rio VPS" -c user.email="vps@riostore.net" commit -qm "VPS live state before phase 6 merge" || true
echo "2/4 Koodka VPS-ka waxaa lagu kaydiyay branch-ka vps-live"

# Never publish keys: stop if anything that looks like a secret or a key file is in the commit.
base=9d8700f
git cat-file -e "$base^{commit}" 2>/dev/null || base=HEAD~1   # the commit the server was on before
files=$(git diff --name-only "$base" HEAD -- riostore | grep -iE '(^|/)(\.env[^/]*|[^/]*\.(pem|key|p12)|id_rsa[^/]*|credentials[^/]*)$' || true)
hits=$(git diff "$base" HEAD -- riostore | grep -E '^\+' | grep -iE "(key|secret|token|password|passwd)[\"']?[[:space:]]*[:=][[:space:]]*[\"'][A-Za-z0-9_./+=-]{16,}" || true)
if [ -n "$files$hits" ]; then
  echo "JOOJI: waxaa ku jira wax u eg fure qarsoodi ah. GitHub looma dirin. Screenshot-kan u dir Claude:"
  [ -n "$files" ] && echo "$files"
  [ -n "$hits" ] && echo "$hits" | sed -E "s/([:=][[:space:]]*[\"']).*/\1*****/" | cut -c1-80
  exit 1
fi
echo "3/4 Hubin: fure qarsoodi ah kuma jiro"

if ! command -v gh >/dev/null 2>&1; then
  apt-get update -qq && apt-get install -y -qq gh >/dev/null
fi
if ! gh auth status -h github.com >/dev/null 2>&1; then
  echo
  echo ">>> Browser-ka ku fur  https://github.com/login/device  oo geli code-ka hoos ka muuqda <<<"
  echo
  gh auth login -h github.com -p https -w
fi
gh auth setup-git -h github.com
git push -q -u origin vps-live
gh auth logout -h github.com >/dev/null 2>&1 <<< "Y" || true
echo "4/4 La diray. Claude u sheeg: 'waa la diray'. Site-ku sidiisii ayuu u shaqaynayaa."
