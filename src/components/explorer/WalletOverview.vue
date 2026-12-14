<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useBlockchain, useWalletStore, useTxDialog } from '@/stores';
import { displayCoin } from '@/libs/coinDisplay';
import {
  accounts,
  allocationAtHeight,
  buckets,
  editWatchlist,
  holdingsView,
  viewHoldings,
  normalize,
  readWatchlist,
  storageKey,
  sum,
  total,
  type Holdings,
  type Watchlist,
} from '@/modules/wallet/utils';
import Glyph from './Glyph.vue';
import AccountActivity from '@/modules/[chain]/account/[address].vue';
import WalletPrice from './WalletPrice.vue';

const dialog = useTxDialog();
const chain = useBlockchain();
const wallet = useWalletStore();
const asset = computed(() => chain.current?.assets[0]);
const prefix = computed(() => chain.current?.bech32Prefix || '');
const saved = ref<Watchlist>({});
const rows = computed(() => accounts(saved.value, chain.chainName, prefix.value, wallet.currentAddress));
const storageError = ref(false);
const form = ref(false);
const input = ref('');
const issue = ref('');
const revision = ref(0);
const activity = ref<InstanceType<typeof AccountActivity>>();
const data = ref<Record<string, Holdings>>({});
const pending = ref(0);
const failed = ref(false);
const busy = computed(() => !!pending.value || !chain.endpoint.address);

function sync() {
  try {
    saved.value = readWatchlist(localStorage.getItem(storageKey));
    storageError.value = false;
  } catch {
    storageError.value = true;
  }
}
function edit(address: string, add: boolean) {
  try {
    const next = readWatchlist(localStorage.getItem(storageKey));
    editWatchlist(next, chain.chainName, address, add);
    localStorage.setItem(storageKey, JSON.stringify(next));
    saved.value = next;
    storageError.value = false;
    form.value = false;
    input.value = '';
  } catch {
    storageError.value = true;
  }
}
function addAddress() {
  const address = normalize(input.value, prefix.value);
  if (!address) issue.value = 'invalid';
  else if (rows.value.some((row) => row.address === address)) issue.value = 'duplicate';
  else edit(address, true);
}
function connect() {
  document.getElementById('PingConnectWallet')?.click();
}
function onStorage(event: StorageEvent) {
  if (!event.key || event.key === storageKey) sync();
}
sync();
onMounted(() => window.addEventListener('storage', onStorage));
onUnmounted(() => window.removeEventListener('storage', onStorage));

watch(
  [rows, () => chain.endpoint.address, asset, revision],
  ([list, endpoint, coin, version], previous, cleanup) => {
    const force = version > 0 && version !== previous?.[3];
    let active = true;
    cleanup(() => {
      active = false;
    });
    data.value = {};
    pending.value = 0;
    failed.value = false;
    if (!endpoint || !coin || !list.length) return;
    const client = chain.rpc;
    const view = holdingsView(client, force);
    pending.value = list.length;
    for (const { address } of list) {
      data.value[address] = {};
      viewHoldings(client, address, coin.base, (part) => {
        if (active) Object.assign(data.value[address], part);
      }, view)
        .then((ok) => {
          if (active && !ok) failed.value = true;
        })
        .catch(() => {
          if (active) failed.value = true;
        })
        .finally(() => {
          if (active) pending.value--;
        });
    }
  },
  { immediate: true }
);

const precise = ref(false);
function format(n?: bigint | string, exact = precise.value) {
  const a = asset.value;
  return n === undefined || !a
    ? '—'
    : displayCoin(
        String(n),
        a.base,
        a.symbol,
        a.denom_units.find((u) => u.denom === a.symbol.toLowerCase())?.exponent ?? 0,
        false,
        exact ? undefined : '0,0.[0000]'
      );
}
const allocation = computed(() =>
  allocationAtHeight(rows.value.map((row) => data.value[row.address]))
);
const holdings = computed(() => sum(allocation.value.map((r) => r.amount)));
const fields = [...buckets, 'rewards'] as const;
const owner = computed(() => wallet.currentAddress);
const watched = computed(() => rows.value.filter(row => !row.connected));
const ownerTotal = computed(() => total(data.value[owner.value] || {}));
const feedback = ref('');
watch(owner, () => { feedback.value = ''; });
function refresh() {
  revision.value++;
  activity.value?.refreshHistory();
}
async function copyAddress() {
  const address = owner.value;
  try {
    await navigator.clipboard.writeText(address);
    if (owner.value === address) feedback.value = 'copied';
  } catch {
    if (owner.value === address) feedback.value = 'copyError';
  }
}
const ring = computed(() => {
  const total = ownerTotal.value;
  if (!total) return 'var(--track)';
  let position = 0;
  const colors = ['var(--bright)', 'var(--green)', '#9482ef'];
  const stops = buckets.map((key, i) => {
    const amount = data.value[owner.value]?.[key];
    const start = position;
    position += (Number(amount || 0) / Number(total)) * 360;
    return colors[i] + ' ' + start + 'deg ' + position + 'deg';
  });
  return 'conic-gradient(' + stops.join(',') + ')';
});
</script>

<template>
  <div class="holdings">
    <div class="v-section-heading">
      <h1>{{ $t('explorer.accountDetails') }}</h1>
      <button
        class="v-primary"
        :disabled="!prefix"
        :aria-expanded="form"
        @click="
          form = !form;
          issue = '';
        "
      >
        <Glyph name="close" :class="{ plus: !form }" />{{ $t('holdings.watch') }}
      </button>
    </div>
    <div class="toolbar">
      <div v-if="rows.length" class="actions">
        <button class="precision" :aria-pressed="precise" @click="precise = !precise">
          {{ $t(precise ? 'holdings.compact' : 'holdings.precise') }}
        </button>
        <button
          class="refresh"
          :disabled="busy"
          :aria-label="$t('holdings.refresh')"
          :title="$t('holdings.refresh')"
          @click="refresh"
        >
          <Glyph name="refresh" :class="{ spin: busy }" />
        </button>
      </div>
    </div>
    <form v-if="form" class="v-card watch" @submit.prevent="addAddress">
      <label for="watch-address">{{ $t('holdings.hint') }}</label>
      <div class="actions">
        <input
          id="watch-address"
          v-model="input"
          placeholder="dora1…"
          autocomplete="off"
          spellcheck="false"
          class="input input-bordered"
          @input="issue = ''"
        />
        <button class="v-primary" type="submit">{{ $t('holdings.import') }}</button>
      </div>
      <p v-if="issue" role="alert">{{ $t('holdings.' + issue) }}</p>
    </form>
    <p v-if="storageError" role="alert">{{ $t('holdings.storage') }}</p>
    <p v-if="failed || chain.connErr" role="alert">{{ $t('holdings.failed') }}</p>
    <section v-if="!rows.length" class="v-card empty">
      <Glyph name="wallet" />
      <h2>{{ $t('holdings.empty') }}</h2>
      <button class="v-primary" @click="connect">{{ $t('explorer.connect') }}</button>
    </section>
    <article v-if="owner" class="v-card entry" :aria-busy="busy">
      <header>
        <span class="badge-state live"><Glyph name="wallet" />{{ wallet.connectedWallet.wallet }}
          <span>{{ $t('holdings.connected') }}</span>
        </span>
        <div class="actions">
          <RouterLink class="v-link" to="/wallet/receive">{{ $t('holdings.receive') }} <Glyph name="right" /></RouterLink>
          <label for="send" class="btn btn-primary btn-sm" @click="dialog.open('send', {}, refresh)">{{ $t('account.btn_send') }}</label>
          <label for="transfer" class="btn btn-sm" @click="dialog.open('transfer', {chain_name:chain.current?.prettyName}, refresh)">{{ $t('account.btn_transfer') }}</label>
        </div>
      </header>
      <button class="address" :title="owner" :aria-label="$t('holdings.copy')" @click="copyAddress">
        <span>{{ owner }}</span><Glyph :name="feedback === 'copied' ? 'check' : 'copy'" />
      </button>
      <small v-if="feedback" role="status">{{ $t('holdings.' + feedback) }}</small>
      <div class="overview">
        <div class="summary">
          <span>{{ $t('holdings.total') }}</span>
          <div class="value">{{ format(ownerTotal) }} <small>{{ asset?.symbol }}</small></div>
          <WalletPrice v-if="asset?.coingecko_id && ownerTotal !== undefined"
            :id="asset.coingecko_id" :quantity="format(ownerTotal, true)" />
          <span>{{ $t('holdings.excluded') }}</span>
        </div>
        <div class="mix">
          <div class="allocation-ring" :style="{ background: ring }" aria-hidden="true"><div><Glyph name="chart" /></div></div>
          <dl>
            <div v-for="key in fields" :key="key">
              <dt>{{ $t('holdings.' + key) }}</dt>
              <dd>{{ format(data[owner]?.[key]) }} <small>{{ asset?.symbol }}</small></dd>
            </div>
          </dl>
        </div>
      </div>
      <details v-if="data[owner]?.other?.length">
        <summary>{{ $t('holdings.other') }} · {{ data[owner].other?.length }}</summary>
        <div v-for="c in data[owner].other" :key="c.denom"><span>{{ c.denom }}</span><b>{{ c.amount }}</b></div>
      </details>
      <button v-if="rows[0]?.saved" class="remove" @click="edit(owner,false)">{{ $t('holdings.remove') }}</button>
    </article>
    <section v-if="watched.length" class="v-card watchlist">
      <h2>{{ $t('explorer.manageAddresses') }} · {{ watched.length }}</h2>
      <details v-if="rows.length > 1">
        <summary>{{ $t('holdings.combined', {count:rows.length}) }} · {{ format(holdings) }} {{ asset?.symbol }}</summary>
        <p>{{ $t('holdings.excluded') }}</p>
        <div v-for="item in allocation" :key="item.key">
          <span>{{ $t('holdings.' + item.key) }}</span><b>{{ format(item.amount) }} {{ asset?.symbol }}</b>
        </div>
        <WalletPrice v-if="asset?.coingecko_id && holdings !== undefined" :id="asset.coingecko_id" :quantity="format(holdings,true)" />
      </details>
      <article v-for="row in watched" :key="row.address" class="watched">
        <header>
          <RouterLink class="address" :title="row.address" :to="'/' + chain.chainName + '/account/' + row.address">
            <span>{{ row.address }}</span><Glyph name="external"/>
          </RouterLink>
          <button class="remove" @click="edit(row.address,false)">{{ $t('holdings.remove') }}</button>
        </header>
        <strong>{{ format(total(data[row.address] || {})) }} {{ asset?.symbol }}</strong>
        <dl class="breakdown">
          <div v-for="key in fields" :key="key">
            <dt>{{ $t('holdings.' + key) }}</dt>
            <dd>{{ format(data[row.address]?.[key]) }} <small>{{ asset?.symbol }}</small></dd>
          </div>
        </dl>
        <details v-if="data[row.address]?.other?.length">
          <summary>{{ $t('holdings.other') }} · {{ data[row.address].other?.length }}</summary>
          <div v-for="c in data[row.address].other" :key="c.denom"><span>{{ c.denom }}</span><b>{{ c.amount }}</b></div>
        </details>
      </article>
    </section>
    <AccountActivity ref="activity" v-if="owner && chain.endpoint.address" :key="chain.chainName + ':' + owner"
      :address="owner" :chain="chain.chainName" :holdings="data[owner] || {}" :loading="busy" @refresh="revision++" />
    <RouterLink class="v-link" to="/wallet/keplr"
      >{{ $t('holdings.keplr') }} <Glyph name="arrow"
    /></RouterLink>
  </div>
</template>

<style scoped>
.holdings {
  --inset: clamp(18px, 2.7vw, 34px);
  font-variant-numeric: tabular-nums;
}
.holdings > .v-card,
.toolbar {
  margin-bottom: 20px;
}
.holdings > .v-card {
  padding: var(--inset);
}
.holdings .v-section-heading,
.actions,
.toolbar,
header,
.badge-state,
.mix,
.overview,
details div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.holdings .v-section-heading {
  flex-direction: row;
}
.plus {
  transform: rotate(45deg);
}
.precision {
  background: var(--surface);
  border: 1px solid var(--stroke);
  padding: 10px 14px;
  border-radius: 14px;
  font-size: 13px;
  font-weight: 590;
  color: var(--text-secondary);
}
.precision:hover {
  color: var(--accent);
}
.refresh {
  padding: 10px;
  background: var(--surface);
  border-radius: 14px;
  border: 1px solid var(--stroke);
}
.refresh:hover,
.remove:hover,
.address:hover {
  color: var(--accent);
}
.spin {
  animation: spin 1.5s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.watch input {
  flex: 1 1 240px;
  min-width: 0;
}
.watch label {
  display: block;
  margin-bottom: 14px;
}
[role='alert'] {
  color: var(--danger-ink);
  padding: 12px 16px;
  border-radius: 14px;
  background: var(--raised);
  margin: 12px 0;
}
.empty {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 24px;
}
.empty > svg {
  width: 52px;
  height: 52px;
  padding: 12px;
  background: var(--soft);
  color: var(--accent);
  border-radius: 16px;
}
.entry {
  position: relative;
  isolation: isolate;
  overflow: hidden;
}
.badge-state {
  font-size: 16px;
  font-weight: 690;
  gap: 9px;
}
.badge-state svg {
  width: 36px;
  height: 36px;
  padding: 8px;
  color: var(--accent);
  background: var(--soft);
  border-radius: 12px;
}
.live span {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 10%, transparent);
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 20px;
}
.address,
.remove,
dt,
.summary > span,
small {
  font-size: 14px;
  font-weight: 510;
  color: var(--text-secondary);
}
.address {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  margin-top: 12px;
  overflow-wrap: anywhere;
}
.address svg {
  flex: none;
  width: 16px;
  margin-left: 5px;
}
.entry .overview {
  margin-top: 26px;
}
.value {
  font-size: clamp(26px, 3vw, 42px);
  font-weight: 740;
  letter-spacing: -0.043em;
  line-height: 1.2;
  margin: 5px 0 9px;
  overflow-wrap: anywhere;
}
.value small {
  font-size: 0.48em;
  letter-spacing: 0;
  font-weight: 640;
}
.breakdown {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 22px;
  border-top: 1px solid var(--line);
  padding-top: 22px;
  margin-top: 26px;
}
.breakdown > div,
.summary,
.mix,
.mix dl {
  min-width: 0;
}
dd {
  margin-top: 6px;
  font-weight: 660;
  font-size: 17px;
  overflow-wrap: anywhere;
  line-height: 1.4;
}
.overview {
  gap: 28px;
}
.overview .summary {
  flex: 1 1 40%;
}
.mix {
  flex: 1 1 390px;
  gap: clamp(16px, 2vw, 32px);
  flex-wrap: nowrap;
}
.allocation-ring,
.allocation-ring div {
  display: grid;
  place-items: center;
  border-radius: 50%;
}
.allocation-ring {
  width: clamp(88px, 11vw, 148px);
  flex: none;
  aspect-ratio: 1;
}
.allocation-ring div {
  width: 78%;
  height: 78%;
  background: var(--surface);
}
.allocation-ring svg {
  width: 36%;
  height: 36%;
  color: var(--accent);
}
.mix dl {
  flex: 1;
}
.mix dl > div {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  padding: 9px 0;
}
.mix dl > div + div {
  border-top: 1px solid var(--line);
}
.mix dd {
  margin: 0;
  font-size: 15px;
}
.mix dt::before {
  content: '';
  display: inline-block;
  width: 9px;
  height: 9px;
  margin-right: 8px;
  border-radius: 50%;
  background: var(--bright);
}
.mix div:nth-child(2) dt::before {
  background: var(--green);
}
.entry .address {
  padding:9px 12px;
  background:var(--raised);
  border-radius:10px;
  font:13px/1.5 ui-monospace, monospace;
}
.entry .address + small { margin-left:8px; }
.entry .remove { margin-top:14px; }
.watched { padding-top:18px; margin-top:18px; border-top:1px solid var(--line); }
.watched header { margin-bottom:10px; }
.watched .address { margin:0; }
.mix div:nth-child(4) dt::before { display:none; }
.mix div:nth-child(4) dt { font-size:13px; }
.mix div:nth-child(3) dt::before {
  background: #9482ef;
}
details {
  margin-top: 22px;
  border-radius: 14px;
  background: var(--bg-active);
  padding: 14px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
details div {
  border-top: 1px solid var(--line);
  padding-top: 12px;
  margin-top: 12px;
}
summary {
  cursor: pointer;
  font-weight: 620;
}
@media (max-width: 840px) {
  .breakdown {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 12px;
  }
  .mix {
    flex-basis: 100%;
  }
  .holdings .v-section-heading {
    gap: 8px;
  }
  .holdings .v-primary {
    padding: 10px 12px;
    font-size: 13px;
  }
  .toolbar .actions {
    width: 100%;
  }
  .toolbar {
    gap: 8px;
  }
  .address,
  dt,
  small,
  .summary > span {
    font-size: 13px;
  }
  .address span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .breakdown small {
    display: block;
    margin-top: 3px;
    font-size: 11px;
  }
  dd {
    font-size: 15px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .spin {
    animation: none;
  }
}
</style>
