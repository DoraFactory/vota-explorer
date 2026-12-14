<script lang="ts" setup>
import { watch } from 'vue';
import { useBlockchain } from '@/stores';
import { useIndexModule } from './indexStore';
import NetworkOverview from '@/components/explorer/NetworkOverview.vue';
import ProposalListItem from '@/components/ProposalListItem.vue';

defineProps(['chain']);

const blockchain = useBlockchain();
const store = useIndexModule();

watch(() => blockchain.chainName, () => {
  store.loadDashboard();
}, { immediate: true });
</script>

<template>
  <div>
    <NetworkOverview />
    <section v-if="blockchain.supportModule('governance')" class="v-card mt-5">
      <div class="v-card-head">
        <h2>{{ $t('index.active_proposals') }}</h2>
        <RouterLink class="v-link" :to="'/' + chain + '/gov'">{{ $t('module.governance') }} →</RouterLink>
      </div>
      <ProposalListItem v-if="store.proposals?.proposals?.length" :proposals="store.proposals" />
      <p v-else-if="store.proposals?.proposals" class="px-6 pb-6 text-secondary">{{ $t('index.no_active_proposals') }}</p>
    </section>
  </div>
</template>

<route>
  {
    meta: {
      i18n: 'dashboard',
      order: 1,
    }
  }
</route>
