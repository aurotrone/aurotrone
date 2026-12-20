#!/bin/bash


replace_mac_app_bundle() {
  local staged="$1" target="$2" previous
  previous="$(mktemp -d "${target}.previous.XXXXXX")" || return 1
  if [[ -e "$target" ]]; then
    mv "$target" "$previous/O.app" || return 1
  fi
  if ! mv "$staged" "$target"; then
    if [[ -e "$previous/O.app" ]]; then
      mv "$previous/O.app" "$target" || {
        echo "ERROR: Restore the previous app from $previous/O.app" >&2
        return 1
      }
    fi
    rmdir "$previous"
    return 1
  fi
  rm -rf "$previous"
}
