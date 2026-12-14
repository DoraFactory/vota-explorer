import { computed, shallowRef, watch } from 'vue';
import { useBaseStore, useBlockchain } from '@/stores';
import { blockHash, blockRow, connectedRows, initialBlocks, priorRows, recentMetadata, type FeedRow } from '@/libs/blockFeed';

export function useBlockFeed(limit = () => 6) {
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
      if (!address || base.recents.length >= limit()) return;
      const rpc = chain.current?.endpoints?.rpc?.[0]?.address;
      if (!rpc) return;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3200);
      metadata = (limit() > 6 ? Promise.resolve(undefined) : initialBlocks(address, rpc))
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

  const liveRows = computed(() => {
    const tip = base.latest;
    if (!tip?.block?.header) return [];
    return connectedRows(tip, [...base.recents.map(blockRow), ...history.value]);
  });
  // Each successful latest-block poll retries a partial window, including
  // polls at the same height.
  watch(
    [endpoint, () => base.latest, limit],
    async ([address, tip], _, cleanup) => {
      if (!address || !tip?.block?.header) return;
      const height = Number(tip.block.header.height);
      const needed = Math.min(limit(), height);
      const prefix = liveRows.value;
      if (prefix.length >= needed) return;
      let stale = false;
      cleanup(() => {
        stale = true;
      });
      const client = chain.rpc;
      let metas = (await metadata) || [];

      if (stale) return;
      try {
        // A short-lived cached window can be behind by more than one height.
        const rpc = chain.current?.endpoints?.rpc?.[0]?.address;
        if (rpc && (!metadata || (metas.length && (
          Number(metas[0].header.height) < height - 1 ||
          Number(metas[metas.length - 1].header.height) > height - needed + 1
        )))) {
          metas = await recentMetadata(rpc, AbortSignal.timeout(2500), height - 1);
          if (stale) return;
        }
        history.value = priorRows(metas, tip, needed - 1);
        metadata = Promise.resolve(metas);
      } catch {
        if (stale) return;
        metadata = undefined;
        // Never publish each REST response as it arrives. A later row may
        // belong to a different fork, even with the right height and chain ID.
        // Re-read the boundary row too. Its parent pointer could have caused
        // the break, in which case fetching only the missing rows cannot heal it.
        const first = Math.max(1, prefix.length - 1);
        const signal = AbortSignal.timeout(3200);
        const results = await Promise.allSettled(
          Array.from({ length: needed - first }, async (_, i) => {
            const h = String(height - first - i);
            const result = await client.getBaseBlockAt(h, signal);
            const header = result?.block?.header;
            if (header?.height !== h || header.chain_id !== tip.block.header.chain_id ||
                !Number.isFinite(Date.parse(header.time))) throw Error('Invalid historical block');
            return blockRow(result);
          })
        );
        if (stale) return;
        const rows = results.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
        history.value = connectedRows(tip, [...prefix.slice(1), ...rows]).slice(1);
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
        || (overlap && overlap.hash !== tip.block_id.hash && overlap.hash !== blockHash(tip.block_id.hash))) {
      preview.value = [];
      base.previewHeight = 0;
    }
  }, { flush: 'sync' });
  const blocks = computed(() => (preview.value.length ? preview.value : liveRows.value).slice(0, limit()));
  const syncing = computed(() => blocks.value.length > 0 &&
    blocks.value.length < Math.min(limit(), Number(blocks.value[0].header.height)));
  const interval = computed(() => {
    if (blocks.value.length < 2) return null;
    const first = blocks.value[0].header;
    const last = blocks.value[blocks.value.length - 1].header;
    const ms =
      (Date.parse(first.time) - Date.parse(last.time)) / (Number(first.height) - Number(last.height));
    return ms > 0 ? (ms / 1000).toFixed(2) : null;
  });
  return { blocks, interval, syncing };
}
