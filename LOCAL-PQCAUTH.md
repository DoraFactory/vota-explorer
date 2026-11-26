# Local PQCAuth testnet integration

GitHub integration snapshot authorized on 2026-11-13, before multi-account UX work. All three repositories use `feat/local-pqcauth-integration`. This is not a production release; deployment and real-wallet acceptance remain separate.

## Local repositories

- Explorer: this checkout, branch `feat/local-pqcauth-integration`, based on `70fc834`.
- Widget: sibling `ping-widget-sdk055`, same feature branch; exact source commit in `widget-manifest.json`.
- Client/signer: sibling `pqcauth-client`, same feature branch; exact source commit in `pqcauth-manifest.json`.

Node 24.14.0 is used for this local build. Dependencies remain locked. SDK and widget artifacts are local source builds, never CDN replacements.

## Build and start

From the client checkout: `npm run check`.
From the widget checkout: `npm ci`, `node --test tests/*.test.mjs`, `npm run build`.

The Explorer manifests pin the reviewed build outputs. If source changes, review the diff and refresh the corresponding artifact hashes; do not bypass checksum verification. `source_commit` pins the committed source used for each build. The widget polyfill embeds its build directory; the current manifest records that directory. A different build environment can change hashes and requires reviewing/regenerating them. The existing deployment workflow has not been enabled for this feature branch or adapted for these local artifacts.

From this Explorer checkout:

```sh
export VOTA_WIDGET_DIST="../ping-widget-sdk055/dist"
export PQCAUTH_DIST="../pqcauth-client/apps/portal/dist"
yarn install --frozen-lockfile
yarn dev-build
yarn dev --mode dev
```

Open `http://127.0.0.1:5173/doravotatestnet/pqcauth`.
Load or reload `../pqcauth-client/apps/signer/dist` in Chrome. The extension is **Dora PQC Signer**, ID `nfnodjgmomnidinilhldbdfpkiobcoid`. It is separate from the old experimental extension.

The dev server binds only to loopback. `/pqc-rest` and `/pqc-rpc/status` proxy fixed testnet upstreams; foreign-origin writes and unrelated paths are refused. The proxy preserves pinned-height response headers that public CORS does not expose. This is a local dev integration, not a production proxy deployment.

## Behavior

- PQCAuth reuses the Explorer wallet connection; keys and passwords only enter the extension.
- Testnet ordinary transactions retain the selected wallet's existing flow, without needing the PQC extension.
- All standard widget actions and Dora-side IBC conversion pass through `UniClient.execute`.
- Effective self-protection and global enforcement determine the route. A missing account policy is distinct from a failed query.
- The protected-operation allowlist covers transfers, delegation, undelegation, redelegation, staking rewards, validator commission, governance vote/deposit and IBC transfers. Each message is validated and reviewed in the signer. Registration, enable and disable are in the management tab.
- Protected unsupported message families stop; no classic fallback. Other chains keep their original flow.
- The coordinator checks the chain before signing and broadcasting; account/network changes cancel the operation.
- PQC result proofs, recipient, amount, memo and exact bytes are verified. Keplr cannot silently change signed bytes.
- Pending hashes are saved before the single broadcast. Unknown outcomes are queried, never resent automatically. Management effects must be checked at H+1.
- Full block downloads are no longer needed by the PQC signer or the transaction form just to discover chain identity. The existing Explorer block feed still loads full block data.

## Acceptance still requiring a real user wallet

1. Check signer connection on the PQCAuth page.
2. Connect Keplr; verify the shown account and chain protection state.
3. Ordinary test account: native transfer uses Keplr alone.
4. Protected test account: import matching signing backup inside the extension; transfer opens PQC review then Keplr; verify inclusion receipt.
5. Protected unsupported action: explicit stop and no wallet signing prompt.
6. Fresh test account: register and verify effective protection; disable/re-enable and verify H+1 behavior.

No real transaction is considered tested until its receipt and resulting state are recorded. Never enter Keplr mnemonics into this integration.
