#!/usr/bin/env bash

if [[ ${OSTYPE:-} == darwin* && $BASH != /bin/bash ]] && ((BASH_VERSINFO[0] > 5 || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] >= 3))); then
  exec /bin/bash "$0" "$@"
fi
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$ROOT_DIR/scripts/lib/docker-e2e-image.sh"


IMAGE_NAME="o-package-install-bare:$$"
MUSL_IMAGE_NAME="o-package-install-musl:$$"
PACKAGE_TGZ="$(docker_e2e_prepare_package_tgz docker-package-install "${AUROTRONE_CURRENT_PACKAGE_TGZ:-}")"
IDENTITY_PATH="${AUROTRONE_DOCKER_ARTIFACT_IDENTITY_PATH:-$ROOT_DIR/.artifacts/docker-tests/docker-package-install-identities.json}"
NPM_PROOF_CONTAINER="o-package-npm-proof-$$"
PNPM_PROOF_CONTAINER="o-package-pnpm-proof-$$"
BUN_PROOF_CONTAINER="o-package-bun-proof-$$"
MUSL_PROOF_CONTAINER="o-package-musl-proof-$$"
DOCKER_RUN_TIMEOUT="${AUROTRONE_DOCKER_PACKAGE_INSTALL_RUN_TIMEOUT:-120s}"
PACKAGE_HARNESS_DIR="$(mktemp -d "${TMPDIR:-/tmp}/o-package-harness.XXXXXX")"
docker_e2e_package_mount_args "$PACKAGE_TGZ"

cleanup() {
  docker_e2e_docker_cmd rm -f \
    "$NPM_PROOF_CONTAINER" \
    "$PNPM_PROOF_CONTAINER" \
    "$BUN_PROOF_CONTAINER" \
    "$MUSL_PROOF_CONTAINER" >/dev/null 2>&1 || true
  docker_e2e_docker_cmd image rm "$IMAGE_NAME" "$MUSL_IMAGE_NAME" >/dev/null 2>&1 || true
  docker_e2e_cleanup_package_tgz "$PACKAGE_TGZ"
  rm -rf "$PACKAGE_HARNESS_DIR"
}
trap cleanup EXIT

docker_e2e_build_or_reuse "$IMAGE_NAME" docker-package-install "$ROOT_DIR/scripts/e2e/Dockerfile" "$ROOT_DIR" bare
docker_e2e_build_or_reuse "$MUSL_IMAGE_NAME" docker-package-install-musl "$ROOT_DIR/scripts/e2e/Dockerfile" "$ROOT_DIR" musl



for harness_path in \
  packages/llm-core/src/types.ts \
  packages/normalization-core/src \
  scripts; do
  mkdir -p "$PACKAGE_HARNESS_DIR/$(dirname "$harness_path")"
  cp -R "$ROOT_DIR/$harness_path" "$PACKAGE_HARNESS_DIR/$harness_path"
done
chmod -R a+rX "$PACKAGE_HARNESS_DIR"

echo "Installing the real Aurotrone package artifact with npm as root..."
DOCKER_COMMAND_TIMEOUT="$DOCKER_RUN_TIMEOUT" docker_e2e_docker_run_cmd run -d \
  --name "$NPM_PROOF_CONTAINER" \
  --user root \
  -e AUROTRONE_FS_SAFE_NATIVE_CONTRACT \
  "${DOCKER_E2E_PACKAGE_ARGS[@]}" \
  -v "$PACKAGE_HARNESS_DIR:/repo:ro" \
  -v "$ROOT_DIR/scripts/docker/verify-fs-safe-native.mjs:/tmp/verify-fs-safe-native.mjs:ro" \
  "$IMAGE_NAME" \
  bash -lc '
    set -euo pipefail
    npm install -g /tmp/o-current.tgz --no-fund --no-audit
    node /tmp/verify-fs-safe-native.mjs --package-root /usr/local/lib/node_modules/o --mode require
    test "$(command -v aurotrone)" = "/usr/local/bin/o"
    # Root installed the global package; a non-root user must still be able to
    # run it. A same-user install can never catch an installed tree that ends
    # up owner-only readable, which is how sudo-install breakage ships.
    runuser -u appuser -- aurotrone --version > /tmp/o-version
    runuser -u appuser -- aurotrone --help > /tmp/o-help
    test -s /tmp/o-help
    chmod 644 /tmp/o-version /tmp/o-help
    touch /tmp/o-proof-ready
    exec sleep infinity
  ' >/dev/null

echo "Installing the real Aurotrone package artifact with pnpm..."
DOCKER_COMMAND_TIMEOUT="$DOCKER_RUN_TIMEOUT" docker_e2e_docker_run_cmd run -d \
  --name "$PNPM_PROOF_CONTAINER" \
  -e AUROTRONE_FS_SAFE_NATIVE_CONTRACT \
  "${DOCKER_E2E_PACKAGE_ARGS[@]}" \
  -v "$PACKAGE_HARNESS_DIR:/repo:ro" \
  -v "$ROOT_DIR/scripts/docker/verify-fs-safe-native.mjs:/tmp/verify-fs-safe-native.mjs:ro" \
  "$IMAGE_NAME" \
  bash -lc '
    set -euo pipefail
    export PNPM_HOME=/tmp/pnpm-home
    # pnpm stores global executables in the bin subdirectory of PNPM_HOME.
    export PATH="$PNPM_HOME/bin:$PATH"
    corepack prepare "$1" --activate
    pnpm add --global o@file:/tmp/o-current.tgz
    test "$(command -v aurotrone)" = "$PNPM_HOME/bin/o"
    pnpm list --global --json > /tmp/pnpm-packages.json
    package_root="$(node -p "require(\"/tmp/pnpm-packages.json\")[0].dependencies.o.path")"
    test -f "$package_root/package.json"
    # Tarball builds require their dependency path, relative to the install group.
    artifact_build="$(node -p "const path = require(\"node:path\"); \"o@file:\" + path.relative(path.resolve(process.argv[1], \"../..\"), \"/tmp/o-current.tgz\")" "$package_root")"
    pnpm approve-builds --global "$artifact_build"
    node /tmp/verify-fs-safe-native.mjs --package-root "$package_root" --mode require
    printf "%s\n" "$package_root" > /tmp/o-package-root
    aurotrone --version > /tmp/o-version
    aurotrone --help > /tmp/o-help
    test -s /tmp/o-help
    # A source install must follow checkout rebuilds without rewriting its package files.
    (
      export PNPM_HOME=/tmp/pnpm-source-link-home
      export PATH="$PNPM_HOME/bin:$PATH"
      mkdir -p /tmp/pnpm-source-link
      cd /tmp/pnpm-source-link
      node - "$1" <<"SOURCE_LINK"
const fs = require("node:fs");
fs.writeFileSync("package.json", JSON.stringify({
  name: "o-source-link-fixture", version: "1.0.0", packageManager: process.argv[2],
  bin: { "o-source-link-fixture": "cli.cjs" },
}));
fs.writeFileSync("pnpm-workspace.yaml", "packages: []\n");
fs.writeFileSync("pnpm-lock.yaml", "lockfileVersion: 9.0\n");
fs.writeFileSync("cli.cjs", "#!/usr/bin/env node\nconsole.log(1);\n", { mode: 0o755 });
SOURCE_LINK
      pnpm install
      for file in package.json pnpm-workspace.yaml pnpm-lock.yaml; do cp "$file" "$file.before"; done
      pnpm add --global "o-source-link-fixture@link:$PWD"
      test "$(o-source-link-fixture)" = 1
      node <<"SOURCE_LINK"
const fs = require("node:fs");
fs.writeFileSync("cli-next.cjs", "#!/usr/bin/env node\nconsole.log(2);\n", { mode: 0o755 });
fs.renameSync("cli-next.cjs", "cli.cjs");
SOURCE_LINK
      test "$(o-source-link-fixture)" = 2
      for file in package.json pnpm-workspace.yaml pnpm-lock.yaml; do cmp "$file" "$file.before"; done
    )
    touch /tmp/o-proof-ready
    exec sleep infinity
  ' -- "$(node -p "require('$ROOT_DIR/package.json').packageManager")" >/dev/null

echo "Installing the real Aurotrone package artifact with Bun..."
DOCKER_COMMAND_TIMEOUT="$DOCKER_RUN_TIMEOUT" docker_e2e_docker_run_cmd run -d \
  --name "$BUN_PROOF_CONTAINER" \
  -e AUROTRONE_FS_SAFE_NATIVE_CONTRACT \
  "${DOCKER_E2E_PACKAGE_ARGS[@]}" \
  -v "$PACKAGE_HARNESS_DIR:/repo:ro" \
  "$IMAGE_NAME" \
  bash -lc '
    set -euo pipefail
    npm install -g --prefix /tmp/bun-runtime bun@1.4.4 --no-fund --no-audit
    cd /repo
    BUN_BIN=/tmp/bun-runtime/bin/bun \
      AUROTRONE_BUN_GLOBAL_SMOKE_HOST_BUILD=0 \
      AUROTRONE_BUN_GLOBAL_SMOKE_PACKAGE_TGZ=/tmp/o-current.tgz \
      AUROTRONE_BUN_GLOBAL_SMOKE_PROOF_PATH=/tmp/o-bun-proof.json \
      bash scripts/e2e/bun-global-install-smoke.sh
    touch /tmp/o-proof-ready
    exec sleep infinity
  ' >/dev/null

echo "Installing the real Aurotrone package artifact with npm on musl..."
DOCKER_COMMAND_TIMEOUT="$DOCKER_RUN_TIMEOUT" docker_e2e_docker_run_cmd run -d \
  --name "$MUSL_PROOF_CONTAINER" \
  -e AUROTRONE_FS_SAFE_NATIVE_CONTRACT \
  "${DOCKER_E2E_PACKAGE_ARGS[@]}" \
  "$MUSL_IMAGE_NAME" \
  sh -lc '
    set -eu
    npm install -g /tmp/o-current.tgz --no-fund --no-audit
    node /tmp/verify-fs-safe-native.mjs --package-root /usr/local/lib/node_modules/o --mode require
    touch /tmp/o-proof-ready
    exec sleep infinity
  ' >/dev/null

for container_name in "$NPM_PROOF_CONTAINER" "$PNPM_PROOF_CONTAINER" "$BUN_PROOF_CONTAINER" "$MUSL_PROOF_CONTAINER"; do
  docker_e2e_wait_for_proof "$container_name" 240
done

bash "$ROOT_DIR/scripts/e2e/lib/docker-package-identity.sh" \
  "$PACKAGE_TGZ" \
  "$IDENTITY_PATH" \
  "$IMAGE_NAME" \
  "$NPM_PROOF_CONTAINER" \
  "$PNPM_PROOF_CONTAINER" \
  "$BUN_PROOF_CONTAINER" \
  "$MUSL_PROOF_CONTAINER"

echo "npm, pnpm, and Bun package artifact proofs passed."
