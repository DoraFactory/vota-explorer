# Separate plugin detection, account connection and transaction progress

Local verification on 2026-11-15.

## Scope and planned checks

Keep plugin detection and account connection out of the transaction dialog. Check plugin presence without wallet access, explain Keplr address/public-key reading before connection, preserve transaction receipts, and reject stale connection results. Validate component handlers, coordinator integration, types, testnet build, and the visible missing-plugin state.

## Implementation

- Plugin detection performs only a signer ping with an eight-second UI deadline. Status stays next to the detection button; no wallet connection is required.
- Account connection uses a dedicated serialized helper and inline feedback. Coordinator connection progress does not open the transaction dialog. Existing receipt/error state is preserved.
- Capture the requested owner and revision before lazy loading. Account/network changes or leaving the page invalidate the result.
- Explain address/public-key reading and the subsequent PQC connection approval. Account mismatch, rejection and unavailable-plugin errors use connection-specific messages.
- Registration, protection changes and transaction execution retain transaction progress. Widget execution still uses its own progress surface.

## Results

- 13 Explorer tests passed, including detection success/failure, connection success/rejection, receipt preservation, concurrency, stale results and component feedback.
- Type checking passed.
- Testnet bundle passed; existing bundle-size, Browserslist and crypto-externalization warnings remain.
- Browser checked at http://127.0.0.1:5173/doravotatestnet/pqcauth without a connected wallet or installed signer: detection failure appeared beside the button, with no transaction modal.
- Actual Keplr connection and signing were not performed. No user passwords, keys or extension storage were accessed.
