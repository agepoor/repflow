#!/usr/bin/env bash
# Cloud container only: the repo's @playwright/test wants a newer headless-shell build than the Chromium that comes
# pre-installed at /opt/pw-browsers (and the network policy blocks `npx playwright install`). This points the build it
# asks for at the installed Chromium, in a browsers folder of its own. Then run Playwright with
#   PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers
set -euo pipefail
rev=$(node -p "require('./node_modules/playwright-core/browsers.json').browsers.find(b => b.name === 'chromium-headless-shell').revision")
d=/tmp/pw-browsers/chromium_headless_shell-$rev/chrome-headless-shell-linux64
mkdir -p "$d"
ln -sf /opt/pw-browsers/chromium "$d/chrome-headless-shell"
echo "headless shell $rev -> /opt/pw-browsers/chromium"
