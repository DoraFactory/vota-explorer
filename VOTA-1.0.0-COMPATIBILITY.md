# Explorer candidate for Vota 1.0.0

Transaction search uses URL-encoded `query` expressions, including combined IBC predicates. Direct CosmJS dependencies are pinned to 0.39.0 and address decoding uses a finite bound compatible with the resolved encoding library.

Wasm navigation entries are removed; bookmarked Wasm pages show a retirement notice without calling old smart-query or execution endpoints. Preserved raw Wasm data is accessible through the chain's dedicated archive API, not through the retired contract UI.

Build the source fork at https://github.com/DoraFactory/ping-widget using its committed npm lock. Set `VOTA_WIDGET_DIST` to that build's dist directory, then run `yarn install --frozen-lockfile --ignore-engines && yarn build`. The preparation script verifies every file listed in widget-manifest.json before copying. Never substitute an unverified CDN bundle.

This is an undeployed candidate. Real wallet-extension and hardware acceptance is separate from injected software-signer browser tests. Historical asset and token conversion features outside Dora are not certified by this change.
