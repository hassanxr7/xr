#!/usr/bin/env bash
# One-time setup: after this, every change pushed to GitHub updates this server by itself
# (GitHub Actions connects with a key that can do one thing only here: run ./update.sh).
# Run on the server:
#   cd /opt/xr && git fetch -q origin claude/laughing-lamport-69quj3 && bash <(git show FETCH_HEAD:riostore/setup-autodeploy.sh)
set -euo pipefail
trap 'echo "JOOJI: qalad ka dhacay line $LINENO. Screenshot u dir Claude."' ERR
REPO=hassanxr7/xr
BRANCH=claude/laughing-lamport-69quj3
cd /opt/xr

# 1. Use the main branch (the server's own changes are already merged into it).
if [ "$(git rev-parse --abbrev-ref HEAD)" != "$BRANCH" ]; then
  git switch -q "$BRANCH"
fi
echo "1/5 Branch: $BRANCH"

# 2. A deploy key that may only run the update script: no shell, no tunnels.
KEY=/root/.ssh/rio_deploy
mkdir -p /root/.ssh && chmod 700 /root/.ssh
[ -f "$KEY" ] || ssh-keygen -q -t ed25519 -N "" -C "rio-github-deploy" -f "$KEY"
touch /root/.ssh/authorized_keys && chmod 600 /root/.ssh/authorized_keys
if ! grep -qF "$(cut -d' ' -f2 "$KEY.pub")" /root/.ssh/authorized_keys; then
  echo "command=\"cd /opt/xr/riostore && ./update.sh 2>&1\",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty $(cat "$KEY.pub")" >> /root/.ssh/authorized_keys
fi
echo "2/5 Furaha deploy-ga waa diyaar (kaliya ./update.sh ayuu samayn karaa)"

HOST=$( (ip -4 route get 1.1.1.1 2>/dev/null || true) | awk '{for (i = 1; i <= NF; i++) if ($i == "src") print $(i + 1)}')
[ -n "$HOST" ] || HOST=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
PORT=$( (sshd -T 2>/dev/null || true) | awk '/^port /{print $2; exit}')
[ -n "$PORT" ] || PORT=$(grep -hE '^[[:space:]]*Port[[:space:]]+[0-9]+' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null | awk '{print $2; exit}' || true)
PORT=${PORT:-22}
KNOWN=$(ssh-keyscan -p "$PORT" -t ed25519 "$HOST" 2>/dev/null || true)
[ -n "$KNOWN" ] || KNOWN=$(ssh-keyscan -p "$PORT" -t ed25519 127.0.0.1 2>/dev/null | sed "s/^[^ ]*/$( [ "$PORT" = 22 ] && echo "$HOST" || echo "[$HOST]:$PORT")/" || true)
[ -n "$HOST" ] && [ -n "$KNOWN" ] || { echo "JOOJI: IP-ga ama furaha server-ka lama helin"; exit 1; }
echo "3/5 Server: $HOST port $PORT"

# 3. Give GitHub the key (stored as encrypted repository secrets; never printed).
if ! command -v gh >/dev/null 2>&1; then
  apt-get update -qq && apt-get install -y -qq gh >/dev/null
fi
if ! gh auth status -h github.com >/dev/null 2>&1; then
  echo
  echo ">>> Browser-ka ku fur  https://github.com/login/device  oo geli code-ka hoos ka muuqda <<<"
  echo
  gh auth login -h github.com -p https -w
fi
gh secret set RIO_VPS_HOST -R "$REPO" -b "$HOST"
gh secret set RIO_VPS_PORT -R "$REPO" -b "$PORT"
gh secret set RIO_VPS_KNOWN_HOSTS -R "$REPO" -b "$KNOWN"
gh secret set RIO_VPS_KEY -R "$REPO" < "$KEY"
gh auth logout -h github.com >/dev/null 2>&1 <<< "Y" || true
echo "4/5 GitHub waa la siiyay furaha (secrets)"

# 4. Update now.
cd /opt/xr/riostore && ./update.sh
echo "5/5 Dhammaad. Claude u sheeg: 'auto-deploy waa diyaar'."
