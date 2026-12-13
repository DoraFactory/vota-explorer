import type { CosmosRestClient } from './client';

const networks = new Map([
  ['https://vota-testnet-rest.dorafactory.org', 'testnet'],
  ['https://vota-rest.dorafactory.org', 'mainnet'],
  ['https://vota-archive-rest.dorafactory.org', 'archive'],
  ['https://dora-api.polkachu.com', 'polkachu'],
]);

export async function readAccountPage(endpoint: string, path: string, height?: string) {
  const base = endpoint.replace(/\/$/, '');
  const network = networks.get(base);
  // A custom node must support CORS and expose the height itself. Never send
  // arbitrary hosts to the gateway or switch nodes in the middle of a read.
  const url = network
    ? '/api/wallet?' + new URLSearchParams({ network, path, ...(height && { height }) })
    : base + path;
  const response = await fetch(url, {
    headers: !network && height ? { 'x-cosmos-block-height': height } : {},
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(18000),
  });
  const metadata = response.headers.get('grpc-metadata-x-cosmos-block-height');
  const actual = response.headers.get('x-cosmos-block-height') ?? metadata;
  if (!response.ok || !actual || !/^[1-9]\d{0,18}$/.test(actual) ||
      BigInt(actual) > BigInt('9223372036854775807') || (metadata !== null && metadata !== actual) ||
      (height && actual !== height)) throw Error('Inconsistent wallet snapshot');
  return { height: actual, data: await response.json() };
}

// An unpinned reader can still show individual balances. A total always
// requires snapshotHeight and successful verification on every contributing page.
export async function accountReader(client: CosmosRestClient) {
  try {
    return await client.accountSnapshot();
  } catch {
    return client;
  }
}
