#!/usr/bin/env bash
# Build the Arco 4 .deb (x64) from a clean checkout state: JS bundles, native helpers, then packaging.
set -euo pipefail
cd "$(dirname "$0")/../.."

pnpm build:desktop
pnpm build:native
pnpm ensure:electron-runtime
pnpm exec electron-builder --config config/arco4/electron-builder.arco4.config.cjs --linux deb --x64 --publish never
ls -1 dist/arco4_*.deb
