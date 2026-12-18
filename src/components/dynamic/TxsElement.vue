<script lang="ts" setup>
import { fromBase64 } from '@cosmjs/encoding';
import { decodeTxRaw } from '@cosmjs/proto-signing';
import { computed } from 'vue';
import { hashTx } from '@/libs';
import { useBlockchain, useFormatter } from '@/stores';

const props = defineProps<{
  value?: string[];
}>();

function shortMsgLabel(typeUrl: string) {
  const leaf = typeUrl.split('.').pop() || typeUrl;
  return leaf.startsWith('Msg') && leaf.length > 3 ? leaf.slice(3) : leaf;
}

const txs = computed(() => {
  return (props.value || []).map((raw) => {
    const bytes = fromBase64(raw);
    const hash = hashTx(bytes);
    try {
      const decoded = decodeTxRaw(bytes);
      const counts = new Map<string, number>();
      for (const msg of decoded.body.messages) {
        const label = shortMsgLabel(msg.typeUrl);
        counts.set(label, (counts.get(label) || 0) + 1);
      }
      const messages = Array.from(counts.entries()).map(([label, count]) =>
        count > 1 ? `${label} ×${count}` : label
      );
      return {
        hash,
        messages,
        fees: decoded.authInfo?.fee?.amount || [],
        memo: decoded.body.memo || '',
      };
    } catch {
      return { hash, messages: [] as string[], fees: [] as any[], memo: '' };
    }
  });
});

const format = useFormatter();
const chain = useBlockchain();
</script>

<template>
  <div v-if="txs.length > 0" class="block-txs-wrap">
    <table class="table block-txs-table w-full">
      <thead>
        <tr>
          <th scope="col">{{ $t('account.hash') }}</th>
          <th scope="col">{{ $t('account.messages') }}</th>
          <th scope="col" class="text-right">{{ $t('block.fees') }}</th>
          <th scope="col">{{ $t('tx.memo') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in txs" :key="item.hash">
          <td :data-label="$t('account.hash')">
            <RouterLink
              :to="`/${chain.chainName}/tx/${item.hash}`"
              class="tx-hash-link font-mono"
              :title="item.hash"
            >
              {{ item.hash }}
            </RouterLink>
          </td>
          <td :data-label="$t('account.messages')">
            <div v-if="item.messages.length" class="msg-pills">
              <span v-for="msg in item.messages" :key="msg" class="msg-pill">{{ msg }}</span>
            </div>
            <span v-else class="tx-muted">—</span>
          </td>
          <td :data-label="$t('block.fees')" class="text-right font-mono tx-fee">
            {{ format.formatTokens(item.fees) || '—' }}
          </td>
          <td :data-label="$t('tx.memo')" class="tx-memo">
            {{ item.memo || '—' }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <div v-else class="txs-empty">{{ $t('account.no_transactions') }}</div>
</template>

<style scoped>
.block-txs-wrap {
  overflow-x: auto;
  font-variant-numeric: tabular-nums;
}
.block-txs-table {
  table-layout: fixed;
}
.block-txs-table th:first-child {
  width: 36%;
}
.block-txs-table th:nth-child(2) {
  width: 28%;
}
.block-txs-table th:nth-child(3) {
  width: 16%;
}
.block-txs-table th:nth-child(4) {
  width: 20%;
}
.tx-hash-link {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
}
.tx-hash-link:hover {
  text-decoration: underline;
}
.msg-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.msg-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 550;
  color: var(--text-main);
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  white-space: nowrap;
}
.tx-fee {
  font-size: 13px;
  white-space: nowrap;
}
.tx-memo {
  font-size: 13px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tx-muted {
  color: var(--muted);
}
.txs-empty {
  padding: 24px;
  text-align: center;
  color: var(--muted);
  font-size: 14px;
}
@media (max-width: 760px) {
  .block-txs-table thead {
    display: none;
  }
  .block-txs-table,
  .block-txs-table tbody,
  .block-txs-table tr {
    display: block;
  }
  .block-txs-table tr {
    padding: 12px 16px;
  }
  .block-txs-table tr + tr {
    border-top: 1px solid var(--line);
  }
  .block-txs-table td {
    display: grid;
    grid-template-columns: 28% minmax(0, 1fr);
    gap: 8px;
    padding: 5px 0;
    border: none;
    text-align: right;
  }
  .block-txs-table td::before {
    content: attr(data-label);
    color: var(--text-secondary);
    text-align: left;
    font-size: 12px;
  }
  .msg-pills {
    justify-content: flex-end;
  }
}
</style>
