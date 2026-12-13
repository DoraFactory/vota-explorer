# Testnet deployment

The testnet source branch is `dev`. Deploy only to the Dora Factory Vercel project `vota-explorer-testnet`; its public alias is `vota-explorer-testnet.vercel.app`. The mainnet project is separate.

Build the widget at the exact commit in `widget-manifest.json` using Node 22.23.2 / npm 10.9.8 and its committed npm lock. Use container `node@sha256:7725a5c2c83eed1d36258c66efae14b1ceccd021db9ed1d9559d3335ed3d68ed`, mount the source at `/work` and set that as the working directory. A dependency polyfill embeds its absolute path in the bundle, so matching the build path is required for byte-identical output. Verify the lock checksum, run `npm ci` and `npm run build`. Set `VOTA_WIDGET_DIST` to that dist directory. The explorer verifies all widget hashes before copying.

Build the explorer with Node 24, Yarn 1.22.22, `yarn install --frozen-lockfile` and `yarn dev-build`. The existing runtime selects `chains/testnet` when the hostname contains `test`; both network JSON configurations remain bundled. Keep the testnet alias and verify the selected chain in the deployed page. Vite `--mode dev` does not select Vercel's Preview environment. The stable testnet site is the production target of the testnet-only Vercel project.

For the current release, builds and validation run on the remote build host. For the PQCAuth build, also set `PQCAUTH_DIST` to the SDK artifact pinned in `pqcauth-manifest.json`. Run `node scripts/package-testnet.cjs` after `yarn dev-build` to package the static site and the same-origin RPC/REST function. Check `/pqc-rpc/status`, a height-pinned `/pqc-rest/doravota/pqcauth/v1/params` response, and the PQCAuth page before assigning the testnet domain. Deploy with `vercel deploy --prebuilt --prod` against the explicitly verified testnet project. Preserve the prior deployment ID for rollback. Source-mode cloud builds require the reviewed widget build above; do not deploy without `VOTA_WIDGET_DIST` or substitute an unpinned CDN bundle.

The GitHub workflow builds the pinned widget before type-checking and building the explorer. It does not publish AWS images or restart EKS. This release uses an explicit prebuilt Vercel deployment after the GitHub source push; Git auto-deployment is not assumed.

After deployment verify the public HTML, JavaScript and widget checksums, testnet endpoints and deep links. Chain-dependent wallet/governance/IBC acceptance follows the public testnet v1.0.0 upgrade. This deployment does not submit an upgrade proposal or change chain binaries.
