<script lang="ts" setup>
import { computed } from '@vue/reactivity';
import MdEditor from 'md-editor-v3';
import { voteShares } from '@/components/explorer/voteShares';
import Glyph from '@/components/explorer/Glyph.vue';
import { useBaseStore, useFormatter, useGovStore, useStakingStore, useTxDialog } from '@/stores';
import { PageRequest, type GovProposal, type GovVote, type Pagination } from '@/types';
import { ref, reactive } from 'vue';
import Countdown from '@/components/Countdown.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import { fromBech32, toHex } from '@cosmjs/encoding';

const props = defineProps(['proposal_id', 'chain']);
const proposal = ref({} as GovProposal);
const format = useFormatter();
const store = useGovStore();
const dialog = useTxDialog();
const stakingStore = useStakingStore();

store.fetchProposal(props.proposal_id).then((res) => {
  const proposalDetail = reactive(res.proposal);
  // Active proposals report their current votes through the tally endpoint.
  if (res.proposal?.status === 'PROPOSAL_STATUS_VOTING_PERIOD') {
    store.fetchTally(props.proposal_id).then((tallRes) => {
      const tally = tallRes?.tally;
      if (tally) proposalDetail.final_tally_result = tally;
    });
  }
  proposal.value = proposalDetail;
});

const plan = computed(() => proposal.value.content?.plan);
const base = useBaseStore();
const height = computed(() => Number(plan.value?.height));
const upgradeCountdown = computed(() => {
  if (proposal.value.status !== 'PROPOSAL_STATUS_PASSED') return 0;
  const current = Number(base.latest?.block?.header?.height);
  if (height.value > 0) return current > 0 ? (height.value - current) * 6000 : 0;
  return new Date(plan.value?.time || '').getTime() - Date.now();
});
const summary = computed(() => proposal.value.content?.description || proposal.value.summary);
const voting = computed(() => proposal.value.status === 'PROPOSAL_STATUS_VOTING_PERIOD');
const depositing = computed(() => proposal.value.status === 'PROPOSAL_STATUS_DEPOSIT_PERIOD');
const milestones = computed(() => {
  const p = proposal.value;
  return [
    { label: 'submit_at', time: p.submit_time },
    ...(depositing.value
      ? [{ label: 'deadline', time: p.deposit_end_time }]
      : [
          { label: 'vote_start_from', time: p.voting_start_time },
          { label: 'vote_end', time: p.voting_end_time },
        ]),
  ].filter((item) => item.time && !item.time.startsWith('0001-'));
});

const votes = ref<GovVote[]>([]);
const votesLoaded = ref(false);
const pageRequest = ref(new PageRequest());
const pageResponse = ref({} as Pagination);

store.fetchProposalVotes(props.proposal_id).then((x) => {
  votes.value = x.votes || [];
  pageResponse.value = x.pagination;
  votesLoaded.value = true;
}).catch(() => {
  votesLoaded.value = true;
});

const votingCountdown = computed((): number => {
  const now = new Date();
  const end = new Date(proposal.value.voting_end_time);
  return end.getTime() - now.getTime();
});

const shares = computed(() => voteShares(proposal.value.final_tally_result));
const choices = [
  { label: 'yes', color: 'var(--green)' },
  { label: 'no', color: '#ff7975' },
  { label: 'veto', color: '#ffac57' },
  { label: 'abstain', color: '#a29bbf' },
];
const ring = computed(() => {
  if (!shares.value) return 'var(--stroke)';
  let end = 0;
  const stops = shares.value.map((n, i) => {
    const start = end;
    end += n;
    return choices[i].color + ' ' + start + '% ' + end + '%';
  });
  return 'conic-gradient(' + stops.join(',') + ')';
});
const bondedRatio = computed(() => {
  const bonded = Number(stakingStore.pool?.bonded_tokens);
  if (!shares.value || !(bonded > 0)) return;
  const { yes, no, no_with_veto, abstain } = proposal.value.final_tally_result;
  const total = [yes, no, no_with_veto, abstain].reduce((n, v) => n + Number(v), 0);
  const percent = (total / bonded) * 100;
  if (!Number.isFinite(percent)) return;
  return percent < 0.01 ? '<0.01%' : percent.toFixed(2) + '%';
});

function showValidatorName(voter: string) {
  const { data } = fromBech32(voter, 1023);
  const hex = toHex(data);
  const v = stakingStore.validators.find(
    (x) => toHex(fromBech32(x.operator_address, 1023).data) === hex
  );
  return v ? v.description.moniker : voter;
}

function pageload(p: number) {
  pageRequest.value.setPage(p);
  store.fetchProposalVotes(props.proposal_id, pageRequest.value).then((x) => {
    votes.value = x.votes;
    pageResponse.value = x.pagination;
  });
}
</script>

<template>
  <div class="proposal">
    <article class="v-card brief">
      <header>
        <span>{{ $t('gov.proposal') }} #{{ proposal_id }}</span>
        <strong v-if="proposal.status" :class="proposal.status">{{
          $t('gov.proposal_statuses.' + proposal.status)
        }}</strong>
      </header>
      <h2>{{ proposal.title || proposal.content?.title }}</h2>
      <dl v-if="plan" class="plan">
        <div>
          <dt>{{ $t('gov.upgrade_plan') }}</dt>
          <dd>{{ plan.name || '—' }}</dd>
        </div>
        <div v-if="height > 0">
          <dt>{{ $t('explorer.height') }}</dt>
          <dd>
            <Glyph name="cube" /><RouterLink
              v-if="height <= Number(base.latest?.block?.header?.height)"
              :to="'/' + chain + '/block/' + height"
              >{{ height.toLocaleString() }}</RouterLink
            ><span v-else>{{ height.toLocaleString() }}</span>
          </dd>
        </div>
        <div v-else-if="plan.time">
          <dt>{{ $t('gov.timeline') }}</dt>
          <dd>{{ format.toDay(plan.time) }}</dd>
        </div>
      </dl>
      <MdEditor
        v-if="summary"
        :model-value="format.multiLine(summary)"
        previewOnly
        theme="dark"
        class="prose-body"
      />
      <details v-if="proposal.content" :open="!summary && !plan">
        <summary>{{ $t('gov.details') }}<Glyph name="down" /></summary>
        <pre>{{ JSON.stringify(proposal.content, null, 2) }}</pre>
      </details>
    </article>
    <section class="v-card result">
      <h2>{{ $t('gov.tally') }}</h2>
      <div class="vote-ring" :style="{ background: ring }">
        <div>
          <b>{{ shares ? Number(shares[0].toFixed(2)) + '%' : '—' }}</b
          >{{ $t('explorer.yesShare') }}
        </div>
      </div>
      <div v-for="(choice, i) in choices" :key="choice.label" class="choice">
        <i :style="{ background: choice.color }" />{{ $t('explorer.' + choice.label) }}
        <b>{{ shares ? shares[i].toFixed(2) + '%' : '—' }}</b>
      </div>
      <div class="ratio" v-if="bondedRatio">
        {{ $t('gov.bondedRatio') }}<b>{{ bondedRatio }}</b>
      </div>
      <label
        v-if="voting"
        for="vote"
        class="btn btn-primary w-full mt-4"
        @click="dialog.open('vote', { proposal_id })"
        >{{ $t('gov.btn_vote') }}</label
      >
      <label
        v-if="depositing || voting"
        for="deposit"
        class="btn w-full mt-3"
        :class="voting ? 'btn-outline' : 'btn-primary'"
        @click="dialog.open('deposit', { proposal_id })"
        >{{ $t('gov.btn_deposit') }}</label
      >
    </section>
    <section class="v-card history">
      <h2>{{ $t('gov.timeline') }}</h2>
      <div class="step" v-for="item in milestones" :key="item.label">
        {{ $t('gov.' + item.label) }}
        <time :datetime="item.time">{{ format.toDay(item.time) }}</time>
      </div>
      <div v-if="upgradeCountdown > 0" class="step">
        {{ $t('gov.upgrade_plan') }} ≈
        <Countdown :time="upgradeCountdown" />
      </div>
      <Countdown v-if="voting && votingCountdown > 0" :time="votingCountdown" />
    </section>
    <section class="v-card voters">
      <h2 class="card-title">{{ $t('gov.votes') }}</h2>
      <div v-if="votes.length" class="overflow-x-auto">
        <table class="table votes-table w-full">
          <thead>
            <tr>
              <th>{{ $t('gov.voter') }}</th>
              <th class="text-right">{{ $t('gov.vote_option') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, index) of votes" :key="index">
              <td class="py-3 text-sm voter-cell">{{ showValidatorName(item.voter) }}</td>
              <td
                v-if="item.option"
                class="py-3 text-sm text-right"
              >
                <span class="vote-pill" :class="item.option">
                  {{ String(item.option).replace('VOTE_OPTION_', '').replaceAll('_', ' ') }}
                </span>
              </td>
              <td v-else-if="item.options" class="py-3 text-sm text-right">
                {{
                  item.options
                    .map(
                      (x) => `${x.option.replace('VOTE_OPTION_', '').replaceAll('_', ' ')} ${format.percent(x.weight)}`
                    )
                    .join(' · ')
                }}
              </td>
            </tr>
          </tbody>
        </table>
        <PaginationBar
          :limit="pageRequest.limit"
          :total="pageResponse.total"
          :callback="pageload"
        />
      </div>
      <p v-else-if="votesLoaded" class="votes-empty" role="status">
        {{ $t(!voting && !depositing && proposal.status ? 'gov.votes_pruned' : 'gov.no_votes') }}
      </p>
    </section>
  </div>
</template>
<style scoped>
.proposal {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(315px, 29%, 390px);
  gap: 18px;
  align-items: start;
  font-variant-numeric: tabular-nums;
}
.proposal .v-card {
  padding: 24px;
}
.proposal .brief {
  padding: clamp(20px, 2.4vw, 36px);
  grid-row: span 2;
  align-self: stretch;
  display: flex;
  flex-direction: column;
  overflow-wrap: anywhere;
}
header,
header strong,
summary,
.choice,
.ratio,
dd {
  display: flex;
  align-items: center;
  gap: 10px;
}
header {
  color: var(--accent);
  font-size: 13px;
  font-weight: 680;
  letter-spacing: 0.065em;
  text-transform: uppercase;
}
header strong {
  gap: 7px;
  padding: 5px 11px;
  background: var(--raised);
  border-radius: 20px;
  letter-spacing: 0;
  font-size: 12px;
  text-transform: none;
}
header strong:before,
.choice i,
.step:before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex: none;
}
header .PROPOSAL_STATUS_PASSED {
  color: var(--green);
  background: #4cd9a516;
}
header :is(.PROPOSAL_STATUS_REJECTED, .PROPOSAL_STATUS_FAILED) {
  color: var(--danger-ink);
  background: #ff797514;
}
.brief h2 {
  margin: 16px 0 24px;
  font-size: clamp(23px, 2vw, 32px);
  line-height: 1.26;
  letter-spacing: -0.035em;
  text-wrap: balance;
}
.plan {
  display: flex;
  gap: 20px;
  padding: 18px 22px;
  background: linear-gradient(110deg, #ff914c0e, transparent), var(--track);
  border-radius: 14px;
  border: 1px solid var(--stroke);
  margin-bottom: 22px;
}
.plan div {
  flex: 1;
  min-width: 0;
}
.plan div + div {
  padding-left: 22px;
  border-left: 1px solid var(--stroke);
}
dt,
.ratio,
.step {
  font-size: 13px;
  color: var(--text-secondary);
  font-weight: 500;
}
dd {
  font-size: 19px;
  font-weight: 650;
  margin-top: 3px;
  letter-spacing: -0.02em;
  gap: 7px;
}
dd svg,
summary svg {
  width: 18px;
  height: 18px;
  color: var(--accent);
}
dd a:hover,
summary:hover {
  color: var(--accent);
}
.prose-body {
  margin-bottom: 22px;
  height: auto;
  background: transparent;
  color: #d1d2db;
}
.prose-body :deep(.md-editor-preview-wrapper) {
  padding: 0;
}
.prose-body :deep(.md-editor-preview),
.prose-body :deep(p) {
  font: inherit;
  font-size: 16px;
  line-height: 1.8;
  letter-spacing: 0.002em;
  color: #d1d2db;
  word-break: normal;
  overflow-wrap: anywhere;
}
.prose-body :deep(a) {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}
details {
  border-top: 1px solid var(--line);
  margin-top: auto;
  padding-top: 18px;
}
summary {
  cursor: pointer;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 620;
}
summary::-webkit-details-marker {
  display: none;
}
details[open] svg {
  transform: rotate(180deg);
}
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: var(--track);
  padding: 16px;
  border-radius: 12px;
  margin-top: 14px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.7;
}
.vote-ring,
.vote-ring div {
  display: grid;
  place-content: center;
  border-radius: 50%;
}
.vote-ring {
  width: 148px;
  height: 148px;
  margin: 20px auto;
}
.vote-ring div {
  width: 124px;
  height: 124px;
  background: var(--surface);
  text-align: center;
  color: var(--text-secondary);
  font-size: 12px;
}
.vote-ring b {
  font-size: 26px;
  letter-spacing: -0.04em;
}
.proposal b,
.step time {
  color: var(--text-main);
  font-weight: 630;
}
.choice {
  font-size: 14px;
  color: #d1d2db;
  padding: 6px 0;
}
.choice b,
.ratio b {
  margin-left: auto;
}
.ratio {
  border-top: 1px solid var(--line);
  padding-top: 16px;
  margin-top: 12px;
}
.step {
  position: relative;
  padding-left: 22px;
  margin-top: 16px;
}
.step:before {
  position: absolute;
  left: 1px;
  top: 6px;
  color: var(--accent);
  box-shadow: 0 0 0 4px var(--soft);
}
.step + .step:after {
  content: '';
  height: calc(100% - 1px);
  width: 1px;
  position: absolute;
  left: 4px;
  bottom: calc(100% - 1px);
  background: var(--stroke);
}
.step time {
  display: block;
  font-size: 14px;
  margin-top: 2px;
}
.voters {
  grid-column: 1/-1;
}
.voters h2 {
  margin-bottom: 14px;
}
.votes-empty {
  padding: 20px 18px;
  border-radius: 14px;
  background: var(--bg-active);
  border: 1px solid var(--line);
  font-size: 13px;
  color: var(--text-secondary);
}
.voter-cell {
  overflow-wrap: anywhere;
}
.vote-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 630;
  background: var(--raised);
  color: var(--text-secondary);
}
.vote-pill.VOTE_OPTION_YES {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 12%, transparent);
}
.vote-pill.VOTE_OPTION_NO {
  color: #ff7975;
  background: #ff797518;
}
.vote-pill.VOTE_OPTION_NO_WITH_VETO {
  color: #ffac57;
  background: #ffac5718;
}
.vote-pill.VOTE_OPTION_ABSTAIN {
  color: #a29bbf;
  background: #a29bbf1a;
}
@media (max-width: 900px) {
  .proposal {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .proposal .v-card {
    padding: 19px;
  }
  .plan {
    padding: 14px;
    gap: 12px;
  }
  .plan div + div {
    padding-left: 12px;
  }
  dd {
    font-size: 16px;
  }
  .prose-body :deep(p) {
    font-size: 15px;
  }
}
</style>
