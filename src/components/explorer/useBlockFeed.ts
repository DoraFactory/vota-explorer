import { computed, shallowRef, watch } from 'vue';
import { useBaseStore, useBlockchain } from '@/stores';
import { blockRow, initialBlocks, priorRows, recentMetadata, type FeedRow } from '@/libs/blockFeed';

export function useBlockFeed() {
  const base = useBaseStore();
  const chain = useBlockchain();
  const preview = shallowRef<FeedRow[]>([]);
  const history = shallowRef<FeedRow[]>([]);
  // Keep the two watchers in the component scope. Stopping a nested watcher
  // during scope disposal mutates Vue's effect list and can interrupt navigation.
  const endpoint = () => chain.endpoint?.address;
  let metadata: ReturnType<typeof recentMetadata> | undefined;
  watch(
    endpoint,
    (address, _, cleanup) => {
      preview.value = [];
      history.value = [];
      metadata = undefined;
      if (!address || base.recents.length >= 6) return;
      const rpc = chain.current?.endpoints?.rpc?.[0]?.address;
      if (!rpc) return;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3200);
      metadata = initialBlocks(address, rpc)
        .then(home => {
          if (controller.signal.aborted) return [];
          if (!home) return recentMetadata(rpc, controller.signal);
          if (!base.recents.length) {
            preview.value = home.rows;
            base.previewHeight = Number(home.rows[0].header.height);
          }
          return home.metas;
        })
        .catch(() => [])
        .finally(() => clearTimeout(timer));
      cleanup(() => {
        controller.abort();
        base.previewHeight = 0;
      });
    },
    { immediate: true }
  );

  watch(
    [endpoint, () => base.currentChainId],
    async ([address, id], _, cleanup) => {
      if (!address || !id || base.recents.length >= 6) return;
      let stale = false;
      cleanup(() => {
        stale = true;
      });
      const client = chain.rpc;
      const tip = base.latest;
      const height = Number(tip.block.header.height);
      let metas = (await metadata) || [];

      if (stale) return;
      try {
        // A short-lived cached window can be behind by more than one height.
        // Refresh the small window before falling back to five full blocks.
        const rpc = chain.current?.endpoints?.rpc?.[0]?.address;
        if (rpc && metas.length && Number(metas[0].header.height) < height - 1) {
          metas = await recentMetadata(rpc, AbortSignal.timeout(2500));
          if (stale) return;
        }
        history.value = priorRows(metas, tip);
      } catch {
        if (stale) return;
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
  // Never splice two tips. A newer display-only snapshot stays labelled until
  // the full node catches up. A conflicting block or network invalidates it.
  watch(() => base.latest, tip => {
    const rows = preview.value;
    if (!rows.length || !tip?.block?.header) return;
    const { chain_id, height } = tip.block.header;
    const overlap = rows.find(row => row.header.height === height);
    if (chain_id !== rows[0].header.chain_id || Number(height) >= Number(rows[0].header.height)
        || (overlap && overlap.hash !== tip.block_id.hash)) {
      preview.value = [];
      base.previewHeight = 0;
    }
  }, { flush: 'sync' });
  const blocks = computed(() => {
    if (preview.value.length) return preview.value;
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
