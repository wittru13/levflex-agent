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
ORG=(${SPRITE_ORG:+-o "$SPRITE_ORG"})
REPO="${AGENT_REPO:-https://github.com/wittru13/levflex-agent.git}"
: "${AGENT_PASSCODE:?Set AGENT_PASSCODE (the passcode you'll type on your phone)}"
DASH="${LEVFLEX_DASHBOARD_URL:-}"

if ! sprite list "${ORG[@]}" 2>/dev/null | grep -qx "${NAME}"; then
  echo "▶ Creating Sprite ${NAME}"
  sprite create "${ORG[@]}" --label levflex-agent --skip-console "${NAME}"
fi

echo "▶ Installing the agent"
sprite exec --no-stdin "${ORG[@]}" -s "${NAME}" -- bash -lc "set -e; if [ -d ~/levflex-agent/.git ]; then cd ~/levflex-agent && git pull -q; else git clone -q ${REPO} ~/levflex-agent; fi; cd ~/levflex-agent && npm install --omit=dev --no-audit --no-fund"

echo "▶ Running it as a service on the Sprite's URL"
sprite exec --no-stdin "${ORG[@]}" -s "${NAME}" -- bash -lc "sprite-env services delete agent >/dev/null 2>&1 || true; sprite-env services create agent --cmd node --args src/server.mjs --dir \$HOME/levflex-agent --env 'AGENT_PASSCODE=${AGENT_PASSCODE},LEVFLEX_DASHBOARD_URL=${DASH},DATA_DIR=\$HOME/levflex-agent-data' --http-port 8080 --no-stream"

echo "▶ Making the URL reachable from your phone (the passcode protects it)"
sprite config update "${ORG[@]}" -s "${NAME}" --url-auth public

sprite info "${ORG[@]}" -s "${NAME}" | grep -i "^URL" || true
echo "✔ Done. Open the URL above on your phone and enter your passcode."
