#!/bin/bash
# Arco 4 deb: harden /opt/arco4, keep chrome-sandbox usable and expose /usr/bin/arco4.
set -e

dir="/opt/arco4"
link="/usr/bin/arco4"
shim="$dir/resources/bin/orca-ide"

if [ -d "$dir" ] && [ ! -L "$dir" ]; then
  chmod go-w "$dir" || true
  if command -v find >/dev/null 2>&1; then
    find "$dir" -xdev \( -type d -o -type f \) \( -perm -020 -o -perm -002 \) -exec chmod go-w {} \; || true
  fi
  sandbox="$dir/chrome-sandbox"
  if [ -f "$sandbox" ] && [ ! -L "$sandbox" ]; then
    chmod 4755 "$sandbox" || true
  fi
fi

if [ -x "$shim" ]; then
  # Only manage our own link; never clobber an unrelated /usr/bin/arco4.
  if { [ ! -e "$link" ] && [ ! -L "$link" ]; } || { [ -L "$link" ] && [ "$(readlink "$link")" = "$shim" ]; }; then
    ln -sfn -- "$shim" "$link"
  fi
fi

exit 0
