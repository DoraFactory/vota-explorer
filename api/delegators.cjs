// Only the public Vota nodes are eligible for shared rankings.
const networks = {
  doravotatestnet: 'https://vota-testnet-rest.dorafactory.org',
  doravota: 'https://vota-rest.dorafactory.org',
};
const snapshots = new Map();
const pending = new Map();
const pageSize = 10;

async function buildRanking(endpoint, validator, requestedHeight) {
  let height = requestedHeight;
  let cursor = '';
  const cursors = new Set();
  const ranked = [];
  do {
    const url = new URL('/cosmos/staking/v1beta1/validators/' + validator + '/delegations', endpoint);
    url.searchParams.set('pagination.limit', '10000');
    if (cursor) url.searchParams.set('pagination.key', cursor);
    const response = await fetch(url, {
      headers: height ? { 'x-cosmos-block-height': height } : {},
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw new Error('Staking query failed');
    const actual = response.headers.get('x-cosmos-block-height') || response.headers.get('grpc-metadata-x-cosmos-block-height');
    if (!actual || !/^\d+$/.test(actual) || (height && actual !== height)) throw new Error('Inconsistent snapshot');
    height = actual;
    const data = await response.json();
    for (const row of data.delegation_responses) {
      ranked.push({ address: row.delegation.delegator_address, amount: BigInt(row.balance.amount), denom: row.balance.denom });
    }
    cursor = data.pagination?.next_key;
    if (cursor && cursors.has(cursor)) throw new Error('Repeated staking cursor');
    if (cursor) cursors.add(cursor);
  } while (cursor);
  ranked.sort((a, b) => a.amount === b.amount ? a.address.localeCompare(b.address) : a.amount > b.amount ? -1 : 1);
  return { height, ranked, created: Date.now() };
}

async function getRanking(network, validator, height) {
  const prefix = network + '/' + validator + '/';
  const key = prefix + (height || 'latest');
  const cached = snapshots.get(key);
  if (cached && (height || Date.now() - cached.created < 60000)) return cached;
  if (pending.has(key)) return pending.get(key);
  if (pending.size >= 16) throw new Error('Busy');
  const build = buildRanking(networks[network], validator, height).then(snapshot => {
    snapshots.set(prefix + snapshot.height, snapshot);
    if (!height) snapshots.set(key, snapshot);
    while (snapshots.size > 32) snapshots.delete(snapshots.keys().next().value);
    return snapshot;
  }).finally(() => pending.delete(key));
  pending.set(key, build);
  return build;
}

module.exports = async function handler(req, res) {
  const query = new URL(req.url, 'http://localhost').searchParams;
  const network = query.get('network');
  const validator = query.get('validator') || '';
  const height = query.get('height');
  const offset = query.get('offset') || '0';
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' || !Object.hasOwn(networks, network) ||
      !/^doravaloper1[023456789acdefghjklmnpqrstuvwxyz]{38}$/.test(validator) ||
      (height !== null && !/^[1-9]\d{0,15}$/.test(height)) || !/^\d{1,8}$/.test(offset) ||
      (Number(offset) > 0 && !height)) {
    res.statusCode = 400;
    return res.end();
  }
  try {
    const snapshot = await getRanking(network, validator, height);
    const rows = snapshot.ranked.slice(Number(offset), Number(offset) + pageSize)
      .map(row => ({ address: row.address, amount: String(row.amount), denom: row.denom }));
    res.setHeader('Vercel-CDN-Cache-Control', height ? 'public, s-maxage=3600' : 'public, s-maxage=60, stale-while-revalidate=60');
    res.setHeader('Cache-Control', 'public, max-age=' + (height ? 3600 : 15));
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ height: snapshot.height, total: snapshot.ranked.length, rows }));
  } catch {
    res.statusCode = 503;
    res.end();
  }
};
