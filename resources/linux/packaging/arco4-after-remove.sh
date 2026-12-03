#!/bin/bash
# Remove only the Arco 4-owned /usr/bin/arco4 link.
set -e

case "${1-}" in
  0 | remove | purge) ;;
  *) exit 0 ;;
esac

link="/usr/bin/arco4"
if [ -L "$link" ]; then
  case "$(readlink "$link" || true)" in
    /opt/arco4/*) rm -f "$link" ;;
  esac
fi

exit 0
