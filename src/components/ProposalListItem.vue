<script lang="ts" setup>
import {
  useBlockchain,
  useFormatter,
  useTxDialog,
} from '@/stores';
import type { PaginatedProposals } from '@/types';
import ProposalProcess from './ProposalProcess.vue';
import type { PropType } from 'vue';
import { defineAsyncComponent, ref } from 'vue';
const ProposalDescription = defineAsyncComponent(() => import('./dynamic/DynamicComponent.vue'));
const dialog = useTxDialog();
defineProps({
  proposals: { type: Object as PropType<PaginatedProposals> },
});

const format = useFormatter();

const chain = useBlockchain();
function showType(v: string) {
  if (v) {
    return v.substring(v.lastIndexOf('.') + 1);
  }
  return v;
}

const statusMap: Record<string, string> = {
  PROPOSAL_STATUS_VOTING_PERIOD: 'VOTING',
  PROPOSAL_STATUS_PASSED: 'PASSED',
  PROPOSAL_STATUS_REJECTED: 'REJECTED',
  PROPOSAL_STATUS_DEPOSIT_PERIOD: 'DEPOSIT'
};
const proposalInfo = ref();
function showDetails(item: unknown) {
  proposalInfo.value = item;
  document.getElementById('proposal-detail-modal')?.click();
}
</script>
<template>
  <div class="v-card proposals">
    <div class="empty" v-if="proposals?.proposals?.length === 0">{{ $t('explorer.noProposals') }}</div>
    <article v-for="item in proposals?.proposals" :key="item.proposal_id">
      <button class="proposal-id" @click="showDetails(item)">#{{ item.proposal_id }}</button>
      <div class="proposal-name">
        <RouterLink :to="'/' + chain.chainName + '/gov/' + item.proposal_id">
          {{ item.content?.title || item.title }}
        </RouterLink>
        <small v-if="item.content">{{ showType(item.content['@type']) }}</small>
      </div>
      <ProposalProcess :tally="item.final_tally_result" />
      <div class="proposal-state">
        <span class="status" :class="statusMap[item.status]">{{ statusMap[item.status] ? $t('gov.proposal_statuses.' + item.status) : item.status }}</span>
        <small>{{ format.toDay(item.voting_end_time, 'date') }}</small>
      </div>
      <label v-if="statusMap[item.status] === 'VOTING'" for="vote" class="btn btn-sm btn-primary"
        @click="dialog.open('vote', { proposal_id: item.proposal_id })">
        {{ item.voterStatus?.replace('VOTE_OPTION_', '') || $t('gov.btn_vote') }}
      </label>
    </article>
    <input type="checkbox" id="proposal-detail-modal" class="modal-toggle" />
    <label for="proposal-detail-modal" class="modal">
      <label class="modal-box !w-11/12 !max-w-5xl" for="">
        <label
          for="proposal-detail-modal"
          class="btn btn-sm btn-circle absolute right-2 top-2"
          >✕</label
        >
        <h3 class="font-bold text-lg pr-9">{{ proposalInfo?.content?.title || proposalInfo?.title }}</h3>
        <p class="py-4">
          <ProposalDescription
            v-if="proposalInfo?.content?.description || proposalInfo?.summary"
            direct="horizontal"
            :value="proposalInfo?.content?.description || proposalInfo?.summary"
          >
          </ProposalDescription>
        </p>
      </label>
    </label>
  </div>
</template>

<style scoped>
.v-card .proposals { border:none; box-shadow:none; }
article:first-of-type { border-radius:20px 20px 0 0; }
article:last-of-type { border-radius:0 0 20px 20px; }
article { display:grid; align-items:center; gap:24px; grid-template-columns:56px minmax(0,1fr) 21% 120px; padding:22px 24px; }
article:has(> .btn) { grid-template-columns:56px minmax(0,1fr) 21% 120px auto; }
article+article { border-top:1px solid var(--line); }
article:hover { background:var(--bg-active); }
.proposal-name a { font-size:16px; font-weight:645; line-height:1.4; overflow-wrap:anywhere; }
.proposal-id { color:var(--accent); background:var(--soft); border-radius:12px; font-size:14px; padding:7px 4px; font-weight:670;
  font-variant-numeric:tabular-nums; border:1px solid color-mix(in srgb,var(--accent) 15%,transparent); }
.proposal-id:hover { transform:translateY(-1px); border-color:var(--accent); }
.proposal-id:active { transform:scale(.97); }
.proposal-name a:hover { color:var(--accent); }
small { font-size:12px; display:block; margin-top:4px; color:var(--muted); }
.proposal-state { text-align:right; font-size:13px; }
.status {
  color:var(--accent); background:color-mix(in srgb,currentColor 10%,transparent);
  display:inline-flex; align-items:center; gap:6px; padding:3px 10px;
  font-size:12px; font-weight:620; border-radius:20px;
}
.status::before { content:''; width:6px; height:6px; background:currentColor; border-radius:50%; }
.proposal-state .PASSED { color:var(--green); }
.proposal-state .REJECTED { color:#ef6464; }
.empty { padding:50px 20px; text-align:center; color:var(--muted); }
@media(max-width:850px) {
  article, article:has(> .btn) { grid-template-columns:minmax(0,1fr) auto; gap:12px; padding:18px; }
  .proposal-state { display:flex; flex-direction:row-reverse; gap:10px; align-items:center; }
  .proposal-state small { margin:0; }
  article:not(:has(> .btn)) :deep(.vote-shares) { grid-column:1/-1; }
  .proposal-id { justify-self:start; padding:4px 10px; }
  .proposal-state { grid-area:1/2; }
  .proposal-name { grid-column:1/-1; }
  .proposal-name a { font-size:16px; }
  .status { max-width:110px; text-align:left; }
}
</style>
