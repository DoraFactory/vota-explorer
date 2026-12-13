<script lang="ts" setup>
import PaginationBar from '@/components/PaginationBar.vue';
import { useBlockchain, useFormatter } from '@/stores';
import { PageRequest, type Connection, type Pagination } from '@/types';
import { computed, onMounted } from 'vue';
import { ref } from 'vue';

import ChainRegistryClient from '@ping-pub/chain-registry-client';
import type { IBCPath } from '@ping-pub/chain-registry-client/dist/types';
import { useRoute } from 'vue-router';
import { useIBCModule } from './connStore';
const route = useRoute();

const props = defineProps(['chain']);
const chainStore = useBlockchain();
const ibcStore = useIBCModule()
const list = ref([] as Connection[]);
const pageRequest = ref(new PageRequest())
const pageResponse = ref({} as Pagination)
const tab = ref('registry');

onMounted(() => {
  pageload(1)
  ibcStore.load()
});

function pageload(p: number) {
  pageRequest.value.setPage(p)
  chainStore.rpc.getIBCConnections(pageRequest.value).then((x) => {
    list.value = x.connections;
    pageResponse.value = x.pagination
    if(!route.params.connection_id && x.connections?.length) {
      ibcStore.showConnection(x.connections[0].id)
    }
  });
}

</script>
<template>
  <div>
    <div class="v-card connection-picker">
      <div class="flex flex-wrap gap-4  items-center">
        <h2 class="card-title py-4">{{ $t('ibc.title') }}</h2>
        <div class="tabs tabs-boxed bg-transparent">
          <button class="tab" :class="{ 'tab-active': tab === 'registry' }" @click="tab = 'registry'">{{ $t('ibc.registry') }}</button>
          <button class="tab" :class="{ 'tab-active': tab === 'favorite' }" @click="tab = 'favorite'">{{ $t('explorer.byId') }}</button>
        </div>
      </div>
      <div>
        <div v-show="tab === 'registry'" class="flex flex-wrap gap-1 p-4 ">
          <p class="text-secondary text-sm" v-if="!ibcStore.commonIBCs.length">{{ $t('explorer.registryEmpty') }}</p>
          <button v-for="s in ibcStore.commonIBCs" class="btn btn-sm btn-outline mr-1" @click="ibcStore.fetchConnection(s.path)">{{ s.from }}
            &#x21cc; {{ s.to }}</button>
        </div>
        <div v-show="tab === 'favorite'" class="flex flex-wrap gap-1 p-4 ">
          <div class="flex items-center flex-wrap gap-2">
            <span class="px-2">{{ $t('ibc.connection_id') }}</span>
            <input v-model="ibcStore.connectionId" type=number class="input input-bordered w-32" min="0"
              :max="pageResponse.total || 0" :placeholder="`0~${pageResponse.total}`" />
            <button class="btn btn-primary" @click="ibcStore.showConnection()">{{ $t('ibc.btn_apply') }}</button>
          </div>
        </div>
      </div>
    </div>
    <div class="mt-5">
        <router-view :key="$route.fullPath"></router-view>
    </div>
  </div>
</template>

<style scoped>
.connection-picker { padding:0 22px 18px; }
.connection-picker>div:first-child { justify-content:space-between; }
.connection-picker>div:nth-child(2)>div { padding:0; }
@media(max-width:600px) {
  .connection-picker>div:first-child { gap:0; }
  .connection-picker .tabs { margin-top:0; }
}
</style>
