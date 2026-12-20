#!/usr/bin/env bash
set -euo pipefail

export HOME=/tmp/o-docker-selected-plugins
export AUROTRONE_STATE_DIR="$HOME/.aurotrone"
export AUROTRONE_CONFIG_PATH="$AUROTRONE_STATE_DIR/aurotrone.json"
export AUROTRONE_DISABLE_BUNDLED_SOURCE_OVERLAYS=1

mkdir -p "$AUROTRONE_STATE_DIR"
node --input-type=module <<'NODE'
import fs from "node:fs";

const entries = Object.fromEntries(
  ["clickclack", "slack", "msteams", "whatsapp"].map((id) => [id, { enabled: true }]),
);
fs.writeFileSync(
  process.env.AUROTRONE_CONFIG_PATH,
  `${JSON.stringify({ plugins: { entries } }, null, 2)}\n`,
  { mode: 0o600 },
);
NODE

for plugin_id in clickclack slack msteams whatsapp clawrouter; do
  node /app/o.mjs plugins inspect "$plugin_id" --runtime --json \
    >"/tmp/o-${plugin_id}-inspect.json"
done

node /o-e2e/assertions.mjs
