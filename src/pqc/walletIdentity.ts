// Read-only identity check. It never signs, switches accounts, or edits keys.
export async function assertSelectedKeplrAccount(keplr: any, owner: string) {
  if (!keplr?.getKey) throw Error('Keplr is unavailable. Reconnect your wallet before checking PQC protection.');
  const key = await keplr.getKey('vota-testnet');
  if (key?.bech32Address !== owner) {
    throw Error('The account selected in Keplr differs from this page. Reconnect Keplr in Explorer to load the selected account. No transaction has been signed or sent.');
  }
}
