import { computed, shallowRef, watch } from 'vue';
import { useBaseStore, useBlockchain } from '@/stores';
import type { Block } from '@/types';

export function useBlockFeed() {
  const base = useBaseStore();
  const chain = useBlockchain();
  const history = shallowRef<Block[]>([]);
  // Seed the empty feed once per endpoint. Keep historical samples separate
  // from real-time wallet and transaction state.
  watch([() => base.currentChainId, () => chain.endpoint?.address], async ([id], _, cleanup) => {
    history.value = [];
    if (!id || !chain.rpc || base.recents.length >= 6) return;
    let stale = false;
    cleanup(() => { stale = true; });
    const height = Number(base.latest.block.header.height);
    const earlier = await Promise.allSettled(Array.from({ length: Math.min(5, Math.max(height - 1, 0)) },
      (_, i) => base.fetchBlock(height - 1 - i)));
    if (!stale) history.value = earlier.flatMap((result, i) => {
      if (result.status !== 'fulfilled') return [];
      const header = result.value?.block?.header;
      return header?.chain_id === id && Number(header.height) === height - 1 - i ? [result.value] : [];
    });
  }, { immediate: true });
  const blocks = computed(() => {
    const unique = new Map([...history.value, ...base.recents].map(b => [b.block.header.height, b]));
    return [...unique.values()].sort((a,b) => Number(b.block.header.height) - Number(a.block.header.height)).slice(0,50);
  });
  const interval = computed(() => {
    if (blocks.value.length < 2) return null;
    const first = blocks.value[0].block.header;
    const last = blocks.value[blocks.value.length - 1].block.header;
    const ms = (Date.parse(first.time) - Date.parse(last.time)) / (Number(first.height) - Number(last.height));
    return ms > 0 ? (ms / 1000).toFixed(2) : null;
  });
  return { blocks, interval };
}
