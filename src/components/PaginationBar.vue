<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({
  total: { type: String },
  limit: { type: Number },
  callback: { type: Function, required: true },
});

const current = ref(1);
const totalPages = computed(() => {
  const total = Number(props.total || 0);
  if (!total || !props.limit || total <= props.limit) return 0;
  return Math.ceil(total / props.limit);
});

watch(() => [props.total, props.limit], () => {
  if (totalPages.value > 0 && current.value > totalPages.value) {
    current.value = 1;
  }
});

type PageItem = { kind: 'page'; page: number } | { kind: 'ellipsis'; id: string };

const items = computed<PageItem[]>(() => {
  const n = totalPages.value;
  if (n <= 1) return [];
  if (n <= 7) {
    return Array.from({ length: n }, (_, i) => ({ kind: 'page' as const, page: i + 1 }));
  }
  const c = current.value;
  const set = new Set<number>([1, n, c, c - 1, c + 1]);
  if (c <= 3) { set.add(2); set.add(3); set.add(4); }
  if (c >= n - 2) { set.add(n - 1); set.add(n - 2); set.add(n - 3); }
  const sorted = [...set].filter(p => p >= 1 && p <= n).sort((a, b) => a - b);
  const out: PageItem[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      out.push({ kind: 'ellipsis', id: `e-${sorted[i - 1]}` });
    }
    out.push({ kind: 'page', page: sorted[i] });
  }
  return out;
});

function gotoPage(pageNum: number) {
  if (pageNum < 1 || pageNum > totalPages.value || pageNum === current.value) return;
  current.value = pageNum;
  props.callback(pageNum);
}
</script>

<template>
  <nav v-if="items.length" class="v-pagination" aria-label="Pagination">
    <button
      type="button"
      class="page-btn"
      :disabled="current <= 1"
      :aria-label="$t('explorer.previous_page')"
      @click="gotoPage(current - 1)"
    >
      ‹
    </button>
    <template v-for="item in items" :key="item.kind === 'page' ? item.page : item.id">
      <span v-if="item.kind === 'ellipsis'" class="page-ellipsis" aria-hidden="true">…</span>
      <button
        v-else
        type="button"
        class="page-btn"
        :class="{ active: item.page === current }"
        :aria-current="item.page === current ? 'page' : undefined"
        @click="gotoPage(item.page)"
      >
        {{ item.page }}
      </button>
    </template>
    <button
      type="button"
      class="page-btn"
      :disabled="current >= totalPages"
      :aria-label="$t('explorer.next_page')"
      @click="gotoPage(current + 1)"
    >
      ›
    </button>
  </nav>
</template>

<style scoped>
.v-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: 20px 0 6px;
  font-variant-numeric: tabular-nums;
}
.page-btn {
  min-width: 36px;
  height: 36px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid var(--stroke);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 620;
  display: inline-grid;
  place-items: center;
  cursor: pointer;
}
.page-btn:hover:not(:disabled):not(.active) {
  background: var(--raised);
  color: var(--text-main);
  border-color: var(--muted);
}
.page-btn.active {
  background: var(--button-face);
  color: #241509;
  border-color: #ff9949;
  box-shadow: var(--button-shadow);
  font-weight: 700;
}
.page-btn:disabled {
  opacity: 0.36;
  cursor: not-allowed;
}
.page-ellipsis {
  padding: 0 4px;
  color: var(--muted);
  font-size: 14px;
}
</style>
