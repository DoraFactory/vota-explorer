const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { createHash } = require('node:crypto');

const code = buildSync({entryPoints:['src/libs/recentTransactions.ts'],bundle:true,
  packages:'external', platform:'node', write:false}).outputFiles[0].text;

function query(fetch) {
  const mod = {exports:{}};
  new Function('module','exports','require','fetch',code)(mod,mod.exports,require,fetch);
  return mod.exports.recentTransactions('https://rpc.example/', 850000, new AbortController().signal);
}
function row(height) {
  const bytes = Buffer.from('unsupported-' + height);
  return {height:String(height),tx:bytes.toString('base64'), hash:createHash('sha256').update(bytes).digest('hex')};
}
const response = txs => Response.json({result:{txs}});

test('sparse transaction history reaches past empty blocks and stops at ten distinct hashes', async () => {
  const queries = [];
  const result = await query(url => {
    assert.equal(url.pathname, '/tx_search');
    assert.equal(url.searchParams.get('order_by'), '"desc"');
    queries.push(url.searchParams.get('query'));
    return response(queries.length === 1 ? [] : queries.length === 2 ? [row(490000),row(490000)] :
      Array.from({length:10},(_,i) => row(300000-i)));
  });
  assert.equal(queries.length,3);
  assert.equal(queries[1], '"tx.height>=350001 AND tx.height<=600000"');
  assert.equal(result.rows.length,10);
  assert.equal(result.rows[0].height,'490000');
  assert.equal(result.rows[9].height,'299992');
  assert.equal(result.partial,false);
});
test('index errors, invalid heights and mismatched hashes never masquerade as empty history', async () => {
  for (const result of [Response.json({error:'offline'}),response([row(900000)]),
    response([{...row(820000),hash:'bad'}])]) await assert.rejects(query(() => result));
  assert.deepEqual(await query(() => response([])),{rows:[],partial:false});
});
