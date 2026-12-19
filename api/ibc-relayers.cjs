// Read-only IBC relayer discovery from recent bounded on-chain UpdateClient transactions.
const networks = {
  doravotatestnet: 'https://vota-testnet-rpc.dorafactory.org',
  doravota: 'https://vota-rpc.dorafactory.org',
};

const cache = new Map();
const pending = new Map();
const TTL_MS = 5 * 60 * 1000;
const WINDOW_BLOCKS = 80000;

function readVarint(buf, offset) {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length && shift < 35) {
    const byte = buf[pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value: result >>> 0, next: pos };
    shift += 7;
  }
  return null;
}

function skipField(buf, offset, wireType) {
  if (wireType === 0) {
    const v = readVarint(buf, offset);
    return v ? v.next : buf.length;
  }
  if (wireType === 1) return Math.min(buf.length, offset + 8);
  if (wireType === 2) {
    const len = readVarint(buf, offset);
    return len ? Math.min(buf.length, len.next + len.value) : buf.length;
  }
  if (wireType === 5) return Math.min(buf.length, offset + 4);
  return buf.length;
}

function extractProtobufBytes(buf, targetField) {
  let pos = 0;
  while (pos < buf.length) {
    const tag = readVarint(buf, pos);
    if (!tag) break;
    const field = tag.value >>> 3;
    const wire = tag.value & 7;
    pos = tag.next;
    if (field === targetField && wire === 2) {
      const len = readVarint(buf, pos);
      if (!len) break;
      const end = Math.min(buf.length, len.next + len.value);
      return buf.subarray(len.next, end);
    }
    pos = skipField(buf, pos, wire);
  }
  return null;
}

function extractTxMemo(base64Tx) {
  if (!base64Tx || typeof base64Tx !== 'string') return '';
  try {
    const raw = Buffer.from(base64Tx, 'base64');
    const body = extractProtobufBytes(raw, 1);
    if (!body) return '';
    const memoBytes = extractProtobufBytes(body, 2);
    if (!memoBytes) return '';
    return memoBytes.toString('utf8').trim();
  } catch {
    return '';
  }
}

function parseRelayerMemo(memo) {
  const clean = (memo || '').replace(/\s+/g, ' ').trim();
  if (!clean) return { operator: '', software: '' };
  const withoutUrl = clean.replace(/\s*\(https?:\/\/[^)]+\)/gi, '').trim();
  const parts = withoutUrl.split('|').map((s) => s.trim()).filter(Boolean);
  let operator = '';
  let software = '';
  for (const part of parts) {
    const sw = part.match(/\b(hermes|rly|relayer-go|ts-relayer|ibc-go)\s*v?([0-9]+(?:\.[0-9]+){1,2})/i);
    if (sw && !software) {
      software = `${sw[1].toLowerCase()} ${sw[2]}`;
    } else if (!operator) {
      operator = part;
    }
  }
  if (!operator && !software) operator = withoutUrl.slice(0, 48);
  return { operator, software };
}

async function fetchRelayers(rpc) {
  const statusRes = await fetch(rpc + '/status', { signal: AbortSignal.timeout(8000) });
  if (!statusRes.ok) throw new Error('RPC status failed');
  const statusJson = await statusRes.json();
  const latest = Number(statusJson?.result?.sync_info?.latest_block_height || 0);
  if (!Number.isSafeInteger(latest) || latest < 1) throw new Error('Invalid height');

  const start = Math.max(1, latest - WINDOW_BLOCKS);
  const url = new URL(rpc + '/tx_search');
  url.search = new URLSearchParams({
    query: `"tx.height>=${start} AND tx.height<=${latest}"`,
    order_by: '"desc"',
    page: '1',
    per_page: '80',
    prove: 'false',
  }).toString();

  const txRes = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!txRes.ok) throw new Error('RPC tx_search failed');
  const txJson = await txRes.json();
  const txs = Array.isArray(txJson?.result?.txs) ? txJson.result.txs : [];

  const byClientMap = new Map();
  for (const tx of txs) {
    const events = tx?.tx_result?.events;
    if (!Array.isArray(events)) continue;
    const clientIds = new Set();
    for (const ev of events) {
      if (ev.type === 'update_client' && Array.isArray(ev.attributes)) {
        const cid = ev.attributes.find((a) => a.key === 'client_id')?.value;
        if (cid && /^07-tendermint-\d+$/.test(cid)) clientIds.add(cid);
      }
    }
    if (!clientIds.size) continue;

    let address = '';
    for (const ev of events) {
      if (ev.type === 'tx' && Array.isArray(ev.attributes)) {
        const payer = ev.attributes.find((a) => a.key === 'fee_payer')?.value;
        if (payer) { address = payer; break; }
      }
    }
    if (!address) {
      for (const ev of events) {
        if (ev.type === 'message' && Array.isArray(ev.attributes)) {
          const sender = ev.attributes.find((a) => a.key === 'sender')?.value;
          if (sender) { address = sender; break; }
        }
      }
    }
    if (!address) continue;

    const memo = extractTxMemo(tx.tx);
    const { operator, software } = parseRelayerMemo(memo);
    const height = Number(tx.height || 0);
    const txhash = String(tx.hash || '').toUpperCase();

    for (const cid of clientIds) {
      const map = byClientMap.get(cid) || new Map();
      const prev = map.get(address);
      if (!prev) {
        map.set(address, {
          address,
          operator,
          software,
          memo,
          lastHeight: height,
          lastTxHash: txhash,
          updates: 1,
        });
      } else {
        prev.updates += 1;
        if (height > prev.lastHeight) {
          prev.lastHeight = height;
          prev.lastTxHash = txhash;
          if (operator) prev.operator = operator;
          if (software) prev.software = software;
          if (memo) prev.memo = memo;
        }
      }
      byClientMap.set(cid, map);
    }
  }

  const byClient = {};
  for (const [cid, map] of byClientMap.entries()) {
    byClient[cid] = Array.from(map.values()).sort((a, b) => b.lastHeight - a.lastHeight);
  }
  return { height: latest, windowBlocks: WINDOW_BLOCKS, asOf: Date.now(), byClient };
}

async function getRelayers(network) {
  const cached = cache.get(network);
  if (cached && Date.now() - cached.asOf < TTL_MS) return cached;
  if (pending.has(network)) return pending.get(network);
  const work = fetchRelayers(networks[network])
    .then((data) => {
      cache.set(network, data);
      return data;
    })
    .finally(() => pending.delete(network));
  pending.set(network, work);
  return work;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const query = new URL(req.url, 'http://localhost').searchParams;
  const network = query.get('network');
  if (req.method !== 'GET' || !Object.hasOwn(networks, network)) {
    res.statusCode = 400;
    return res.end();
  }
  try {
    const data = await getRelayers(network);
    res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(data));
  } catch {
    res.statusCode = 503;
    res.end('{}');
  }
};
