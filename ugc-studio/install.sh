#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
for tool in node npm pdftoppm pdfinfo ffmpeg ffprobe; do
  command -v "$tool" >/dev/null || { echo "Dependência ausente: $tool" >&2; exit 1; }
done
browser=${HYPERFRAMES_BROWSER_PATH:-$(command -v chromium || command -v google-chrome || true)}
[[ -x "$browser" ]] || { echo "Defina HYPERFRAMES_BROWSER_PATH para um executável Chromium." >&2; exit 1; }
npm ci --no-fund --no-audit --cache "$PWD/.npm"
./node_modules/.bin/hyperframes --version
