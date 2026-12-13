<script lang="ts" setup>
import {
  useBlockchain,
  useFormatter,
  useTxDialog,
} from '@/stores';
import { select } from '@/components/dynamic/index';
import type { PaginatedProposals } from '@/types';
import ProposalProcess from './ProposalProcess.vue';
import type { PropType } from 'vue';
import { ref } from 'vue';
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
  <div class="proposals">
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
        <span :class="statusMap[item.status]">{{ statusMap[item.status] ? $t('gov.proposal_statuses.' + item.status) : item.status }}</span>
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
        <h3 class="font-bold text-lg">Description</h3>
        <p class="py-4">
          <Component
            v-if="proposalInfo?.content?.description || proposalInfo?.summary"
            :is="select(proposalInfo?.content?.description || proposalInfo?.summary, 'horizontal')"
            :value="proposalInfo?.content?.description || proposalInfo?.summary"
          >
          </Component>
        </p>
      </label>
    </label>
  </div>
</template>

<style scoped>
.proposals { background:var(--surface); border-radius:18px; border:1px solid var(--stroke); }
.v-card .proposals { border:none; }
article { display:grid; align-items:center; gap:24px; grid-template-columns:52px minmax(0,1fr) 21% 120px auto; padding:22px 24px; }
article+article { border-top:1px solid var(--line); }
article:hover { background:var(--bg-active); }
.proposal-name a { font-size:15px; font-weight:500; overflow-wrap:anywhere; }
.proposal-id { color:var(--accent); background:var(--soft); border-radius:9px; font-size:13px; padding:6px 3px; }
.proposal-name a:hover { color:var(--accent); }
small { font-size:12px; display:block; margin-top:4px; color:var(--muted); }
.proposal-state { text-align:right; font-size:13px; }
.proposal-state span { color:var(--accent); }
.proposal-state .PASSED { color:var(--green); }
.proposal-state .REJECTED { color:#ef6464; }
.empty { padding:50px 20px; text-align:center; color:var(--muted); }
@media(max-width:850px) {
  article { grid-template-columns:1fr auto; gap:14px; padding:18px; }
  .proposal-id { justify-self:start; padding:4px 10px; }
  .proposal-state { grid-area:1/2; }
  .proposal-name { grid-column:1/-1; }
  .proposal-name a { font-size:14px; }
}
</style>
