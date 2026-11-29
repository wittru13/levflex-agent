#!/usr/bin/env bash
# Put the Levflex agent on a Fly.io Sprite.
#
#   AGENT_PASSCODE=... LEVFLEX_DASHBOARD_URL=https://yourgym.levflex.com [SPRITE_ORG=your-org] ./scripts/setup-sprite.sh [sprite-name]
#
# Before running:
#   1. Install the CLI and sign in:  curl -fsSL https://sprites.dev/install.sh | sh && sprite login
#   2. In the Fly.io dashboard → Sprites → Connectors, add:
#        - Anthropic (your Anthropic API key)
#        - Custom API named "levflex": base URL https://levflex.com, token = your Levflex agent
#          token (lfa_…), auth "header" with prefix "Bearer"
#      and give both access to Sprites with the label "levflex-agent".
#
# Nothing secret goes onto the Sprite: both credentials stay in Fly's gateway.
set -euo pipefail
NAME="${1:-levflex-agent}"
REPO="${AGENT_REPO:-https://github.com/wittru13/levflex-agent.git}"
DASH="${LEVFLEX_DASHBOARD_URL:-}"
if [ -z "${AGENT_PASSCODE:-}" ]; then
  echo "Set AGENT_PASSCODE (the passcode you will type on your phone)." >&2
  exit 1
fi

# sprite <command> [-o org] <args…>
sp() {
  local cmd="$1"
  shift
  if [ -n "${SPRITE_ORG:-}" ]; then sprite "$cmd" -o "$SPRITE_ORG" "$@"; else sprite "$cmd" "$@"; fi
}

if ! sp list 2>/dev/null | grep -qx "${NAME}"; then
  echo "▶ Creating Sprite ${NAME}"
  sp create --label levflex-agent --skip-console "${NAME}"
fi

echo "▶ Installing the agent"
sp exec --no-stdin -s "${NAME}" -- bash -c "set -e; if [ -d ~/levflex-agent/.git ]; then cd ~/levflex-agent && git pull -q; else git clone -q ${REPO} ~/levflex-agent; fi; cd ~/levflex-agent && npm install --omit=dev --no-audit --no-fund"

echo "▶ Running it as a service on the Sprite's URL"
sp exec --no-stdin -s "${NAME}" -- bash -c "sprite-env services delete agent >/dev/null 2>&1 || true; sprite-env services create agent --cmd node --args src/server.mjs --dir /home/sprite/levflex-agent --env 'AGENT_PASSCODE=${AGENT_PASSCODE},LEVFLEX_DASHBOARD_URL=${DASH},DATA_DIR=/home/sprite/levflex-agent-data' --http-port 8080 --no-stream"

echo "▶ Making the URL reachable from your phone (the passcode protects it)"
sp config update -s "${NAME}" --url-auth public

sp info -s "${NAME}" | grep -i "^URL" || true
echo "✔ Done. Open the URL above on your phone and enter your passcode."
