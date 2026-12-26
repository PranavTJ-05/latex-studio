#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
test -s dist/index.html
mkdir -p release
tar -czf release/latex-studio.tar.gz dist public/studio.svg package.json package-lock.json README.md compiler.ts server.ts start.ts mcp.ts sample.ts templates.ts scripts/setup.py
cd release
sha256sum latex-studio.tar.gz > SHA256SUMS
