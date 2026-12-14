const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { toBech32 } = require('@cosmjs/encoding');
const moduleSource = buildSync({
  entryPoints: ['src/modules/wallet/utils.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
}).outputFiles[0].text;
const mod = { exports: {} };
new Function('module', 'exports', 'require', moduleSource)(mod, mod.exports, require);
const { normalize, readWatchlist, editWatchlist, accounts, total, sum, loadHoldings } = mod.exports;
const address = (n) => toBech32('dora', new Uint8Array(20).fill(n));
const chain = 'doravotatestnet';
const list = (saved, owner) => accounts(saved, chain, 'dora', owner);

test('connected addresses are immediately visible without writing to watch storage', () => {
  const saved = readWatchlist(null);
  assert.deepEqual(list(saved, address(1)), [{ address: address(1), connected: true, saved: false }]);
  assert.equal(list(saved, address(2))[0].address, address(2));
  assert.deepEqual(list(saved, ''), []);
  assert.equal(JSON.stringify(saved), '{}');
});

test('legacy saved addresses never double count or reuse stored REST endpoints', () => {
  const saved = readWatchlist(
    JSON.stringify({
      old: [
        { chainName: chain, address: address(1), endpoint: 'https://invalid.example' },
        { chainName: 'doravota', address: address(1) },
      ],
    })
  );
  assert.deepEqual(list(saved, address(1)), [{ address: address(1), connected: true, saved: true }]);
  editWatchlist(saved, chain, address(2), true);
  assert.deepEqual(
    list(saved, address(2)).map((r) => r.address),
    [address(2), address(1)]
  );
  editWatchlist(saved, chain, address(1), false);
  assert.deepEqual(
    list(saved, '').map((r) => r.address),
    [address(2)]
  );
  assert.equal(accounts(saved, 'doravota', 'dora', '').length, 1);
});

test('invalid saved data and invalid input are not imported', () => {
  assert.throws(() => readWatchlist('broken'));
  assert.throws(() => readWatchlist('{"bad":[{}]}'));
  assert.equal(normalize(address(1) + 'a', 'dora'), '');
  assert.equal(normalize(address(1), 'cosmos'), '');
  assert.equal(normalize(' ' + address(1).toUpperCase() + ' ', 'dora'), address(1));
});

const coin = (amount) => ({ denom: 'peaka', amount });
const client = {
  async accountSnapshot() {
    return { ...this, snapshotHeight: '123' };
  },
  async getBankBalances() {
    return { balances: [coin('900719925474099300001'), { denom: 'ibc/test', amount: '7' }] };
  },
  async getStakingDelegations() {
    return { delegation_responses: [{ balance: coin('55') }, { balance: coin('44') }] };
  },
  async getStakingDelegatorUnbonding() {
    return { unbonding_responses: [{ entries: [{ balance: '20' }, { balance: '30' }] }] };
  },
  async getDistributionDelegatorRewards() {
    return { total: [coin('4.220001')] };
  },
};
async function read(changes = {}) {
  const row = {};
  const ok = await loadHoldings({ ...client, ...changes }, address(1), 'peaka', (part) =>
    Object.assign(row, part)
  );
  return { ok, row };
}
test('exact holdings include unbonding, exclude pending rewards and foreign balances', async () => {
  const { ok, row } = await read();
  assert.ok(ok);
  assert.equal(row.rewards, '4.220001');
  assert.equal(row.other[0].amount, '7');
  assert.equal(total(row), 900719925474099300150n);
  assert.equal(sum([total(row), total(row)]), 1801439850948198600300n);
});
test('the account breakdown and its totals share the same snapshot', async () => {
  const { row } = await read();
  assert.equal(row.delegations.length, 2);
  assert.equal(row.delegations.reduce((n, d) => n + BigInt(d.balance.amount), 0n), row.staked);
  assert.equal(row.releases[0].entries.reduce((n, e) => n + BigInt(e.balance), 0n), row.unbonding);
  assert.equal(row.rewardDetails.total[0].amount, row.rewards);
});
test('a failed endpoint leaves partial data available and suppresses incomplete totals', async () => {
  const { ok, row } = await read({
    async getStakingDelegations() {
      throw Error('offline');
    },
  });
  assert.equal(ok, false);
  assert.equal(row.bank, 900719925474099300001n);
  assert.equal(total(row), undefined);
  assert.equal(sum([total(row), 35n]), undefined);
});
test('new accounts with no records have a genuine zero balance', async () => {
  const { ok, row } = await read({
    async getBankBalances() {
      return { balances: [] };
    },
    async getStakingDelegations() {
      return { delegation_responses: [] };
    },
    async getStakingDelegatorUnbonding() {
      return { unbonding_responses: [] };
    },
    async getDistributionDelegatorRewards() {
      return { total: [] };
    },
  });
  assert.ok(ok);
  assert.equal(total(row), 0n);
  assert.equal(row.rewards, '0');
});

const { viewHoldings, holdingsView, allocationAtHeight } = mod.exports;
test('fast wallet tab switches reuse data, isolated by client, address and denomination', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let calls = 0;
  const source = { ...client, async getBankBalances() { return { balances: [coin(String(++calls))] }; } };
  async function view(c = source, a = address(1), force = false) {
    const row = {};
    assert.ok(await viewHoldings(c, a, 'peaka', part => Object.assign(row, part), force));
    return row.bank;
  }
  assert.deepEqual(await Promise.all([view(), view()]), [1n, 1n]);
  assert.equal(await view(), 1n);
  assert.equal(await view(source, address(2)), 2n);
  assert.equal(await view({...source}), 3n);
  assert.equal(await view(source, address(1), true), 4n);
  t.mock.timers.tick(6001);
  assert.equal(await view(), 5n);
  await viewHoldings(source, address(1), 'other', () => {});
  assert.equal(calls, 6);
});

test('incomplete holdings never suppress a retry', async () => {
  let calls = 0;
  const source = {
    ...client,
    async getBankBalances() {
      if (++calls === 1) throw Error('offline');
      return { balances: [coin('23')] };
    }
  };
  const row = {};
  const view = () => viewHoldings(source, address(1), 'peaka', part => Object.assign(row, part));
  assert.equal(await view(), false);
  assert.equal(row.bank, undefined);
  assert.equal(await view(), true);
  assert.equal(row.bank, 23n);
});

test('without a verifiable block, balances remain visible but totals are withheld', async () => {
  const { ok, row } = await read({
    async accountSnapshot() { throw Error('Height hidden by CORS'); },
    async getBankBalances() { return { balances: [coin('100')] }; },
    async getStakingDelegations() { return { delegation_responses: [] }; },
    async getStakingDelegatorUnbonding() {
      return { unbonding_responses: [{ entries: [{ balance: '40' }] }] };
    },
  });
  assert.equal(ok, false);
  assert.equal(row.bank, 100n);
  assert.equal(row.unbonding, 40n);
  assert.equal(total(row), undefined);
  assert.equal(sum(allocationAtHeight([row]).map(r => r.amount)), undefined);
});

test('holdings never accept a base amount already rounded as a JavaScript number', async () => {
  for (const amount of [9007199254740992, undefined]) {
    const { ok, row } = await read({ async getBankBalances() { return { balances: [coin(amount)] }; } });
    assert.equal(ok, false);
    assert.equal(total(row), undefined);
  }
});

test('all watched addresses share one height, including after a forced refresh', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let pins = 0;
  const source = {
    ...client,
    async accountSnapshot() { return { ...this, snapshotHeight: String(++pins) }; }
  };
  async function portfolio(force) {
    const view = holdingsView(source, force);
    return Promise.all([address(1), address(2)].map(async owner => {
      const row = {};
      assert.ok(await viewHoldings(source, owner, 'peaka', part => Object.assign(row, part), view));
      return row;
    }));
  }
  const first = await portfolio(false);
  assert.deepEqual(first.map(r => r.height), ['1', '1']);
  assert.deepEqual(await portfolio(false), first);
  const next = await portfolio(true);
  assert.deepEqual(next.map(r => r.height), ['2', '2']);
  assert.equal(sum(allocationAtHeight(next).map(r => r.amount)), 1801439850948198600300n);
  assert.equal(sum(allocationAtHeight([first[0], next[1]]).map(r => r.amount)), undefined);
});
