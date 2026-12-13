// Fixed public endpoints only. No account data, caller headers or signing requests.
const rest = 'https://vota-testnet-rest.dorafactory.org/cosmos/base/tendermint/v1beta1/blocks/latest';
const rpc = 'https://vota-testnet-rpc.dorafactory.org/blockchain';
let pending;

async function read(url, timeout) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), redirect: 'error' });
  if (!res.ok) throw Error('Node unavailable');
  return res.json();
}

async function windowAtTip() {
  const [tip, history] = await Promise.all([
    read(rest, 2100),
    read(rpc, 1700).catch(() => null),
  ]);
  const { block, block_id } = tip;
  const h = block?.header;
  const age = Date.now() - Date.parse(h?.time);
  if (h?.chain_id !== 'vota-testnet' || !/^[1-9]\d*$/.test(h.height) ||
      !Number.isSafeInteger(Number(h.height)) || !block_id?.hash ||
      !(age >= -5000 && age < 20000) || !Array.isArray(block.last_commit?.signatures) ||
      !Array.isArray(block.data?.txs)) throw Error('Invalid or stale tip');

  // Do not forward the duplicate sdk_block. The client anchors the history
  // to the REST header and falls back to REST at individual heights.
  const metas = history?.result?.block_metas;
  return JSON.stringify({
    tip: { block_id, block },
    metas: Array.isArray(metas) ? metas.slice(0, 10) : [],
  });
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
    pending ??= windowAtTip().finally(() => { pending = undefined; });
    const data = await pending;
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=1, must-revalidate');
    res.end(data);
  } catch {
    res.statusCode = 503;
    res.end('{}');
  }
};
