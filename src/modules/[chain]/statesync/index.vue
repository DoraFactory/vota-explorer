<script lang="ts" setup>
import { useBaseStore, useBlockchain } from '@/stores';
import type { NodeInfo } from '@/types';
import { fromBase64, toHex } from '@cosmjs/encoding';
import { onMounted, ref } from 'vue';
import { computed } from 'vue';

const props = defineProps(['hash', 'chain']);
const blockchain = useBlockchain();
const base = useBaseStore();
const nodeInfo = ref({} as NodeInfo);

const height = ref(0);
const hash = ref('');
const failed = ref(false);
async function loadTrustBlock() {
  try {
    const latest = Number((await base.fetchLatest()).block.header.height);
    const target = Math.floor((latest - 2000) / 1000) * 1000;
    if (!Number.isSafeInteger(target) || target <= 0) throw Error('No reference block');
    const result = await base.fetchBlock(target);
    const bytes = fromBase64(result.block_id.hash);
    if (bytes.length !== 32 || Number(result.block.header.height) !== target) throw Error('Invalid reference block');
    height.value = target;
    hash.value = toHex(bytes).toUpperCase();
  } catch { failed.value = true; }
}
const rpcs = computed(() => {
  return blockchain.current?.endpoints?.rpc
    ?.map((x) => x.address)
    .join(',');
});

const appName = computed(() => {
  return nodeInfo.value.application_version?.app_name || 'dorad';
});

onMounted(() => {
  loadTrustBlock();
  blockchain.rpc.getBaseNodeInfo().then((x) => {
    nodeInfo.value = x;
  }).catch(() => { failed.value = true; });
});
</script>
<template>
  <div>
    <div class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow">
      <h2 class="card-title truncate mb-2">{{ $t('statesync.title') }}</h2>
      <div class="text-sm">
        {{ $t('statesync.description') }}
        <a
          class="text-primary lowercase"
          href="https://blog.cosmos.network/cosmos-sdk-state-sync-guide-99e4cf43be2f"
          >{{ $t('statesync.here') }}&nbsp;</a
        >
        <a
        class="lowercase">
        {{ $t('statesync.for_more_info') }}.</a>
      </div>
    </div>

    <div class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow">
      <h2 class="card-title truncate mb-2">
        {{ $t('statesync.title_2') }}
      </h2>
      <div class="text-sm">
        1. {{ $t('statesync.text_1') }} ({{ appName }} {{ $t('statesync.version') }}:
        {{ nodeInfo.application_version?.version || '' }})
        <br />
        {{ $t('statesync.text_1_1') }}.
        <br />
        <br />
        2. {{ $t('statesync.text_2') }}<br />
        {{ $t('statesync.text_2_1') }}.
        <br /><br />
        <div v-if="failed" role="alert" class="bg-base-200 rounded-xl p-4">{{ $t('holdings.unavailable') }}</div>
        <div v-else-if="hash" class="mockup-code bg-base-200 my-2">
            <pre data-prefix=">"><code class="text-main">[statesync]</code></pre>
            <pre data-prefix=">"><code class="text-main">enable = true</code></pre>
            <pre data-prefix=">"><code class="text-gray-800"></code></pre>
            <pre data-prefix=">"><code class="text-main">rpc_servers = "{{ rpcs }}"</code></pre>
            <pre data-prefix=">"><code class="text-main">trust_height = {{ height }} </code></pre>
            <pre data-prefix=">"><code class="text-main">trust_hash = "{{hash}}"</code></pre>
            <pre data-prefix=">"><code class="text-main"></code></pre>
            <pre data-prefix=">"><code class="text-secondary"># 2/3 of unbonding time</code></pre>
            <pre data-prefix=">"><code class="text-main">trust_period = "168h"</code></pre>
        </div>
        <br />
        3. {{ $t('statesync.text_3') }}: <code class="bg-base-200 text-gray-600 px-2 py-px mx-1 rounded shadow">{{ appName }} start</code>
        <br />
        {{ $t('statesync.text_3_1') }}
        <code class="bg-base-200 text-gray-600 px-2 py-px mx-1 rounded shadow">{{ appName }} unsafe-reset-all</code> or
        <code class="bg-base-200 text-gray-600 px-2 py-px mx-1 rounded shadow">{{ appName }} tendermint unsafe-reset-all --home ~/.HOME</code>
        {{ $t('statesync.text_3_2') }}.
      </div>
    </div>

    <div class="bg-base-100 px-4 pt-3 pb-4 rounded shadow">
      <h2 class="card-title truncate mb-2">{{ $t('statesync.title_3') }}</h2>
      <div class="text-sm">
        {{ $t('statesync.text_title_3') }}
        <br /><br />
        <div class="mockup-code bg-base-200 my-2">
            <pre data-prefix=">"><code class="text-main">[state-sync]</code></pre>
            <pre data-prefix=">"><code class="text-secondary"># snapshot-interval specifies the block interval at which local state sync snapshots are</code></pre>
            <pre data-prefix=">"><code class="text-secondary"># taken (0 to disable). Must be a multiple of pruning-keep-every.</code></pre>
            <pre data-prefix=">"><code class="text-main">snapshot-interval = 1000</code></pre>
            <pre data-prefix=">"><code class="text-main"></code></pre>
            <pre data-prefix=">"><code class="text-secondary"># snapshot-keep-recent specifies the number of recent snapshots to keep and serve (0 to keep all). Each snapshot is about 500MiB</code></pre>
            <pre data-prefix=">"><code class="text-main">snapshot-keep-recent = 2</code></pre>
        </div>
      </div>
    </div>
  </div>
</template>

<route>
    {
      meta: {
        i18n: 'state-sync'
      }
    }
  </route>
