# Testnet deployment

The testnet source branch is `dev`. Deploy only to the Dora Factory Vercel project `vota-explorer-testnet`; its public alias is `maci-explorer-testnet.vercel.app`. The mainnet project is separate.

Build the widget at the exact commit in `widget-manifest.json` using Node 22.23.2 / npm 10.9.8 and its committed npm lock. Verify the lock checksum, run `npm ci` and `npm run build`. Set `VOTA_WIDGET_DIST` to that dist directory. The explorer verifies all widget hashes before copying.

Build the explorer with Node 24, Yarn 1.22.22, `yarn install --frozen-lockfile` and `yarn dev-build`. The existing runtime selects `chains/testnet` when the hostname contains `test`; both network JSON configurations remain bundled. Keep the testnet alias and verify the selected chain in the deployed page. Vite `--mode dev` does not select Vercel's Preview environment. The stable testnet site is the production target of the testnet-only Vercel project.

For the current release, builds and validation run on the remote build host. Package `dist` as Vercel Build Output API v3 static output with filesystem routing followed by `/index.html` fallback. Deploy with `vercel deploy --prebuilt --prod` against the explicitly verified testnet project. Preserve the prior deployment ID for rollback. Source-mode cloud builds require the reviewed widget build above; do not deploy without `VOTA_WIDGET_DIST` or substitute an unpinned CDN bundle.

The GitHub workflow builds the pinned widget before type-checking and building the explorer. It does not publish AWS images or restart EKS. This release uses an explicit prebuilt Vercel deployment after the GitHub source push; Git auto-deployment is not assumed.

After deployment verify the public HTML, JavaScript and widget checksums, testnet endpoints and deep links. Chain-dependent wallet/governance/IBC acceptance follows the public testnet v1.0.0 upgrade. This deployment does not submit an upgrade proposal or change chain binaries.
