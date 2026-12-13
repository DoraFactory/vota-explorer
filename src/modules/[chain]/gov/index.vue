<script lang="ts" setup>
import SegmentedControl from '@/components/explorer/SegmentedControl.vue';
import { useGovStore } from '@/stores';
import ProposalListItem from '@/components/ProposalListItem.vue';
import { ref, onMounted } from 'vue';
import PaginationBar from '@/components/PaginationBar.vue';
import { PageRequest } from '@/types';

const filters = [
    { id: '1', name: 'gov.deposit' },
    { id: '2', name: 'gov.voting' },
    { id: '3', name: 'gov.passed' },
    { id: '4', name: 'gov.rejected' },
];
const tab = ref('2');
const store = useGovStore();
const pageRequest = ref(new PageRequest())

onMounted(() => {
    store.fetchProposals('2').then((x) => {
        if (x?.proposals?.length === 0) {
            tab.value = '3';
        }
        store.fetchProposals('3');
        store.fetchProposals('4');
        store.fetchProposals('1');
    });
});

function page(p: number) {
    pageRequest.value.setPage(p)
    store.fetchProposals(tab.value, pageRequest.value)
}

</script>
<template>
    <div>
        <SegmentedControl class="mb-5" :aria-label="$t('module.governance')">
            <button v-for="filter in filters" :key="filter.id" class="tab"
                :class="{ 'tab-active': tab === filter.id }" :aria-pressed="tab === filter.id"
                @click="tab = filter.id">{{ $t(filter.name) }}</button>
        </SegmentedControl>
        <ProposalListItem :proposals="store?.proposals[tab]" />
        <PaginationBar :total="store?.proposals[tab]?.pagination?.total" :limit="pageRequest.limit" :callback="page" />
    </div>
</template>
<route>
  {
    meta: {
      i18n: 'governance',
      order: 2
    }
  }
</route>
