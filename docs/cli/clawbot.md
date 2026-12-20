---
summary: "CLI reference for `aurotrone clawbot` (legacy alias namespace)"
read_when:
  - You maintain older scripts using `aurotrone clawbot ...`
  - You need migration guidance to current commands
title: "Clawbot"
---

# `aurotrone clawbot`

Legacy alias namespace kept for backward compatibility. It registers the same QR command as the top-level CLI, so `aurotrone clawbot qr` accepts every [`aurotrone qr`](/cli/qr) flag. No removal is scheduled; prefer the top-level commands in new scripts.

## Migration

Prefer the modern top-level command:

- `aurotrone clawbot qr` -> `aurotrone qr`

## Related

- [CLI reference](/cli)
