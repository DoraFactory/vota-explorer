<script lang="ts" setup>
import { ref } from '@vue/reactivity';
import { useBlockchain, useFormatter } from '@/stores';
import { PageRequest, type Pagination, type Coin } from '@/types';
import { onMounted } from 'vue';
import PaginationBar from '@/components/PaginationBar.vue';
const props = defineProps(['chain']);

const format = useFormatter();
const chainStore = useBlockchain()

const list = ref([] as Coin[])

const pageRequest = ref(new PageRequest())
const pageResponse = ref({} as Pagination)

onMounted(() => {
  pageload(1)
});

function pageload(p: number) {
  pageRequest.value.setPage(p)
  chainStore.rpc.getBankSupply(pageRequest.value).then(x => {
    list.value = x.supply
    pageResponse.value = x.pagination
  });
}

</script>
<template>
    <div class="v-card overflow-auto">
        <table class="table table-compact w-full">
            <thead>
                <tr>
                    <th>{{ $t('holdings.denom') }}</th>
                    <th class="text-right">{{ $t('holdings.amount') }}</th>
                </tr>
            </thead>
            <tr v-for="item in list" :key="item.denom">
                <td class="break-all whitespace-normal">{{ item.denom  }}</td>
                <td class="text-right font-semibold" :title="item.amount">{{ item.denom === chainStore.current?.assets[0].base ? format.formatToken(item) : item.amount }}</td>
            </tr>
        </table>
        <PaginationBar :limit="pageRequest.limit" :total="pageResponse.total" :callback="pageload" />
    </div>
</template>

<route>
    {
      meta: {
        i18n: 'supply',
        order: 17
      }
    }
  </route>
