// Display-only testnet data. No user-supplied endpoints, headers or signing requests.
const rpc = 'https://vota-testnet-rpc.dorafactory.org/blockchain';
let pending;

async function readWindow() {
  const response = await fetch(rpc, { signal: AbortSignal.timeout(1900), redirect: 'error' });
  if (!response.ok) throw Error('RPC unavailable');
  const source = (await response.json()).result?.block_metas;
  if (!Array.isArray(source) || source.length < 6) throw Error('Incomplete history');
  const metas = source.slice(0, 6).map(({ block_id, header, num_txs }) => {
    const { chain_id, height, time, proposer_address, last_block_id } = header;
    if (chain_id !== 'vota-testnet') throw Error('Wrong network');
    return {
      block_id: { hash: block_id.hash }, num_txs,
      header: { chain_id, height, time, proposer_address, last_block_id: { hash: last_block_id.hash } },
    };
  });
  const age = Date.now() - Date.parse(metas[0].header.time);
  if (!(age >= -5000 && age < 14000)) throw Error('Stale block window');
  return JSON.stringify({ metas });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET');
    return res.end('{}');
  }
  try {
    const start = Date.now();
    pending ??= readWindow().finally(() => { pending = undefined; });
    const data = await pending;
    res.setHeader('Server-Timing', 'rpc;dur=' + (Date.now() - start));
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=2, stale-while-revalidate=6');
    res.end(data);
  } catch {
    res.statusCode = 503;
    res.end('{}');
  }
};
