<script setup lang="ts">
import { computed } from 'vue';
import type { Tally } from '@/types';
import { voteShares } from './explorer/voteShares';
const props = defineProps<{ tally?: Tally }>();
const shares = computed(() => voteShares(props.tally));
const labels = ['yes', 'no', 'veto', 'abstain'];
</script>
<template>
  <div v-if="shares" class="vote-shares">
    <div>{{ $t('explorer.yesShare') }} <strong>{{ shares[0].toFixed(2) }}%</strong></div>
    <div class="vote-track" role="img" :aria-label="shares.map((n,i) => $t('explorer.' + labels[i]) + ' ' + n.toFixed(2) + '%').join(', ')">
      <span v-for="(n, i) of shares" :key="labels[i]" :style="{width:n + '%'}"
        :title="$t('explorer.' + labels[i]) + ' ' + n.toFixed(2) + '%'" />
    </div>
  </div>
  <span v-else>—</span>
</template>
<style scoped>
.vote-shares { display:grid; gap:8px; color:var(--text-secondary); font-size:13px; font-weight:500; }
.vote-shares strong { float:right; color:var(--text-main); font-weight:650; font-variant-numeric:tabular-nums; }
.vote-track { height:6px; border-radius:5px; overflow:hidden; display:flex; background:var(--raised); }
.vote-track span { background:linear-gradient(100deg,color-mix(in srgb, var(--green) 78%, #258886),var(--green)); }
.vote-track span:nth-child(2) { background:#fa6f67; }
.vote-track span:nth-child(3) { background:#c44361; }
.vote-track span:nth-child(4) { background:#777989; }
</style>
