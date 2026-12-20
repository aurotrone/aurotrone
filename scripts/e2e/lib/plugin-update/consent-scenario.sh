#!/usr/bin/env bash
set -euo pipefail

source scripts/lib/o-e2e-instance.sh
o_e2e_eval_test_state_from_b64 "${AUROTRONE_TEST_STATE_SCRIPT_B64:?missing isolated state}"
o_e2e_install_package /tmp/consent-install.log "mounted Aurotrone package" /tmp/consent-prefix
package_root="$(o_e2e_package_root /tmp/consent-prefix)"
entry="$package_root/o.mjs"
export PATH="/tmp/consent-prefix/bin:$PATH"
export NPM_CONFIG_PREFIX=/tmp/consent-prefix
node scripts/e2e/lib/plugin-update/probe.mjs consent "$entry" "$AUROTRONE_CURRENT_PACKAGE_TGZ"
