// Same-origin gateway for the public testnet Explorer. Only forward protocol headers.
const explorer = 'https://vota-testnet-explorer.dorafactory.org';
const rest = 'https://vota-testnet-rest.dorafactory.org';
const rpc = 'https://vota-testnet-rpc.dorafactory.org';
const accountPath = /^\/doravota\/pqcauth\/v1\/accounts\/dora1[a-z0-9]+(?:\/keys\/[0-9]+)?$/;
const accountKeys = /^\/doravota\/pqcauth\/v1\/accounts\/dora1[a-z0-9]+\/keys$/;
const accountInfo = /^\/cosmos\/auth\/v1beta1\/account_info\/dora1[a-z0-9]+$/;
const receipt = /^\/cosmos\/tx\/v1beta1\/txs\/[a-fA-F0-9]{64}$/;
const readPaths = ['/doravota/pqcauth/v1/params', '/cosmos/base/tendermint/v1beta1/node_info'];
const writePaths = ['/cosmos/tx/v1beta1/txs', '/cosmos/tx/v1beta1/simulate'];

function target(method, endpoint, query) {
  if (method === 'GET' && endpoint === 'pqc-rpc/status' && !query.size) return rpc + '/status';
  if (!endpoint.startsWith('pqc-rest/')) return;
  const path = endpoint.slice('pqc-rest'.length);
  if (method === 'GET' && accountKeys.test(path)) {
    if (query.get('pagination.limit') !== '1') return;
    if (query.has('pagination.reverse') && query.get('pagination.reverse') !== 'true') return;
    if (query.size !== (query.has('pagination.reverse') ? 2 : 1)) return;
    return rest + path + '?' + query;
  }
  if (query.size) return;
  if (method === 'GET' && (readPaths.includes(path) || accountPath.test(path) || accountInfo.test(path) || receipt.test(path))) return rest + path;
  if (method === 'POST' && writePaths.includes(path)) return rest + path;
}

function error(res, status, message) {
  res.statusCode = status;
  res.end(JSON.stringify({ message }));
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  const url = new URL(req.url, explorer);
  const query = url.searchParams;
  const routed = query.getAll('__endpoint');
  if (routed.length > 1) return error(res, 400, 'Invalid endpoint');
  query.delete('__endpoint');
  const endpoint = url.pathname.startsWith('/pqc-') ? url.pathname.slice(1) : routed[0] || '';
  const destination = target(req.method, endpoint, query);
  if (!destination) return error(res, 404, 'Unknown testnet endpoint or method');
  const origin = req.headers.origin;
  if ((origin || req.method === 'POST') && origin !== explorer) return error(res, 403, 'Invalid Explorer origin');
  const headers = { Accept: 'application/json' };
  const height = req.headers['x-cosmos-block-height'];
  if (height !== undefined) {
    if (!/^[1-9][0-9]{0,18}$/.test(height) || BigInt(height) > 9223372036854775807n) return error(res, 400, 'Invalid block height');
    headers['x-cosmos-block-height'] = height;
  }
  try {
    let body;
    if (req.method === 'POST') {
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return error(res, 415, 'Expected JSON');
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 256 * 1024) return error(res, 413, 'Transaction request is too large');
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
      headers['Content-Type'] = 'application/json';
    }
    const upstream = await fetch(destination, { method: req.method, headers, body, redirect: 'error', signal: AbortSignal.timeout(18000) });
    if (!upstream.headers.get('content-type')?.includes('application/json')) return error(res, 502, 'Testnet returned a non-JSON response');
    const result = Buffer.from(await upstream.arrayBuffer());
    const pinned = upstream.headers.get('x-cosmos-block-height');
    if (pinned) res.setHeader('x-cosmos-block-height', pinned);
    res.statusCode = upstream.status;
    res.end(result);
  } catch {
    error(res, 502, 'Testnet request did not complete');
  }
};
