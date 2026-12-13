import { computed, shallowRef, watch } from 'vue';
import { useBaseStore, useBlockchain } from '@/stores';
import { blockRow, priorRows, recentMetadata, type FeedRow } from '@/libs/blockFeed';

export function useBlockFeed() {
  const base = useBaseStore();
  const chain = useBlockchain();
  const history = shallowRef<FeedRow[]>([]);
  // Start the compact RPC read alongside the latest REST block, not after it.
  watch(
    () => chain.endpoint?.address,
    (endpoint, _, cleanup) => {
      history.value = [];
      if (!endpoint || base.recents.length >= 6) return;
      const client = chain.rpc;
      const rpc = chain.current?.endpoints?.rpc?.[0]?.address;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3200);
      const metadata = rpc ? recentMetadata(rpc, controller.signal).catch(() => []) : [];
      let stale = false;
      let started = false;
      const stop = watch(
        () => base.currentChainId,
        async (id) => {
          if (!id || started) return;
          started = true;
          const tip = base.latest;
          const height = Number(tip.block.header.height);
          const metas = await metadata;
          clearTimeout(timer);
          if (stale) return;
          try {
            history.value = priorRows(metas, tip);
          } catch {
            // Preserve the REST-only path on unavailable or mismatched RPCs.
            await Promise.allSettled(
              Array.from({ length: Math.min(5, Math.max(height - 1, 0)) }, async (_, i) => {
                const h = height - 1 - i;
                const result = await client.getBaseBlockAt(String(h));
                const header = result?.block?.header;
                if (!stale && header?.chain_id === id && Number(header.height) === h)
                  history.value = [...history.value, blockRow(result)];
              })
            );
          }
        },
        { immediate: true }
      );
      cleanup(() => {
        stale = true;
        stop();
        clearTimeout(timer);
        controller.abort();
      });
    },
    { immediate: true }
  );
  const blocks = computed(() => {
    const unique = new Map(
      [...history.value, ...base.recents.map(blockRow)].map((b) => [b.header.height, b])
    );
    return [...unique.values()]
      .sort((a, b) => Number(b.header.height) - Number(a.header.height))
      .slice(0, 50);
  });
  const interval = computed(() => {
    if (blocks.value.length < 2) return null;
    const first = blocks.value[0].header;
    const last = blocks.value[blocks.value.length - 1].header;
    const ms =
      (Date.parse(first.time) - Date.parse(last.time)) / (Number(first.height) - Number(last.height));
    return ms > 0 ? (ms / 1000).toFixed(2) : null;
  });
  return { blocks, interval };
}
