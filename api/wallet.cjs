// The public nodes accept height-pinned reads but do not expose the height to
// cross-origin browsers. Only relay the read-only routes needed by the wallet.
const networks = {
  testnet: 'https://vota-testnet-rest.dorafactory.org',
  mainnet: 'https://vota-rest.dorafactory.org',
  archive: 'https://vota-archive-rest.dorafactory.org',
  polkachu: 'https://dora-api.polkachu.com',
};
const heightHeader = 'x-cosmos-block-height';
const address = 'dora1[023456789acdefghjklmnpqrstuvwxyz]{38,58}';
const accountRoute = new RegExp('^/cosmos/(?:' + [
  'bank/v1beta1/balances/' + address,
  'staking/v1beta1/delegations/' + address,
  'staking/v1beta1/delegators/' + address + '/unbonding_delegations',
  'distribution/v1beta1/delegators/' + address + '/rewards',
].join('|') + ')(?:\\?pagination\\.key=[a-zA-Z0-9%]{1,2048})?$');

function validHeight(height) {
  return /^[1-9]\d{0,18}$/.test(height) && BigInt(height) <= 9223372036854775807n;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const query = new URL(req.url, 'http://localhost').searchParams;
  const network = query.get('network');
  const path = query.get('path');
  const height = query.get('height');
  const allowed = height === null
    ? path === '/cosmos/staking/v1beta1/params'
    : validHeight(height) && accountRoute.test(path);
  if (req.method !== 'GET' || !Object.hasOwn(networks, network) || !allowed) {
    res.statusCode = 400;
    return res.end();
  }
  try {
    const upstream = await fetch(networks[network] + path, {
      headers: height ? { [heightHeader]: height } : {},
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    const direct = upstream.headers.get(heightHeader);
    const metadata = upstream.headers.get('grpc-metadata-' + heightHeader);
    const actual = direct ?? metadata;
    if (!upstream.ok || !upstream.headers.get('content-type')?.includes('application/json') ||
        !validHeight(actual) || (metadata !== null && metadata !== actual) || (height && actual !== height)) {
      throw Error('Wallet snapshot unavailable');
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    res.setHeader(heightHeader, actual);
    res.setHeader('Content-Type', 'application/json');
    res.end(body);
  } catch {
    res.statusCode = 502;
    res.end();
  }
};
