# Rebuild the reviewed Vota widget

Use the exact source_commit in widget-manifest.json and the committed root package-lock.json. Build remotely in a clean directory using Node 22.23.2 with npm ci followed by npm run build. Do not add yarn.lock to the widget source. Verify the lock SHA-256 against the manifest.

Set VOTA_WIDGET_DIST to that dist directory and run yarn install --frozen-lockfile --ignore-engines followed by yarn build in the explorer. The explorer keeps its own committed yarn.lock. prepare-dora-widget.cjs checks every widget file against widget-manifest.json before copying; a mismatch must stop the build.

The widget displays pending confirmation for an ambiguous broadcast or transaction lookup. Check status queries the existing transaction hash and does not re-sign or re-broadcast. This source update is not production deployment. Real wallet and hardware acceptance remains separate.
