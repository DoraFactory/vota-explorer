<script lang="ts" setup>
import { ref, computed } from 'vue';
import {
  useFormatter,
  useStakingStore,
  useBlockchain,
  useDashboard,
} from '@/stores';
import { consensusPubkeyToHexAddress, valconsToBase64 } from '@/libs';
import type { SigningInfo } from '@/types/slashing';
import { CosmosRestClient } from '@/libs/client';

const props = defineProps(['chain']);

const stakingStore = useStakingStore();
const format = useFormatter();
const chainStore = useBlockchain();
const dashboard = useDashboard()
// storage local favorite validator ids
const local = ref(JSON.parse(localStorage.getItem('uptime-validators') || '{}') as Record<string, {name: string, address: string}[]>)
const loadFailed = ref(false)
const signingInfo = ref({} as Record<string, SigningInfo[]>);
const selected = ref([] as string[])
const selectChain = ref(chainStore.chainName)
const validators = computed(() => stakingStore.validators)
const keyword = ref("")

function loadSigningInfo(chainName: string) {
  const chain = dashboard.chains[chainName]
  if(chain && chain.endpoints.rest) {
    const client = CosmosRestClient.newDefault(chain.endpoints.rest[0].address)
    client.getSlashingSigningInfos().then( resp => {
      signingInfo.value[chainName] = resp.info
    }).catch(() => { loadFailed.value = true })
  }
}
if(local.value) Object.keys(local.value).map(chainName => {
  loadSigningInfo(chainName)
})

function initial() {
  keyword.value = ''
  selected.value = []
  const vals = local.value[selectChain.value]
  if(vals) {
    selected.value = vals.map(x => x.address)
  }
}

const filterValidators = computed(() => {
  if(keyword.value) {
    return validators.value.filter(x => x.description.moniker.toLowerCase().includes(keyword.value.toLowerCase()))
  }
  return validators.value
})

const list = computed(() => {
  const list = [] as any[]
  if(local.value) Object.keys(local.value).map( chainName => {
    const vals = local.value[chainName]
    const info = signingInfo.value[chainName]
    if(vals && info) {
      vals.forEach(v => {
        const signingInfo = info.find(x => valconsToBase64(x.address) === v.address)
        list.push( {
          chainName,
          v,
          signingInfo,
        })
      })
    }
  })
  return list
})

function add() {
  if(!signingInfo.value[selectChain.value]) {
    loadSigningInfo(selectChain.value)
  }
  const newList = [] as { name: string; address: string; }[]
  selected.value.forEach(x => {
    const validator = validators.value.find(v => (consensusPubkeyToHexAddress(v.consensus_pubkey) === x))
    if(validator) newList.push({
      name: validator.description.moniker || x,
      address: x
    })
  })
  if(!local.value) local.value = {}
  local.value[selectChain.value] = newList

  localStorage.setItem("uptime-validators", JSON.stringify(local.value))
}

function color(v: string) {
  if(v) {
    const n = Number(v)
    if(n < 10) return " badge-success"
    if(n > 1000) return " badge-error"
    if(n > 0) return " badge-warning"
  }
}

</script>

<template>
  <div>
    <div class="v-card">
      <div class="v-card-head flex-wrap">
        <h2>{{ $t('uptime.my_validators') }}</h2>
        <label for="add-validator" class="btn btn-primary">{{ $t('uptime.add_validators') }}</label>
      </div>
      <p v-if="loadFailed" class="text-secondary px-6 pb-6" role="alert">{{ $t('holdings.unavailable') }}</p>
      <p v-else-if="!list.length" class="text-secondary px-6 pb-6">{{ $t('uptime.add_validators_monitor') }}</p>
      <div v-else class="overflow-x-auto rounded-b-2xl">
      <table class="table table-compact w-full">
        <thead>
          <tr>
            <th>{{ $t('uptime.no') }}</th>
            <th>{{ $t('holdings.network') }}</th>
            <th>{{ $t('account.validator') }}</th>
            <th>{{ $t('holdings.offset') }}</th>
            <th>{{ $t('uptime.last_jailed_time') }}</th>
            <th>{{ $t('uptime.tombstoned') }}</th>
            <th>{{ $t('uptime.missing_blocks') }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(v, i) in list" class="hover">
            <td>{{ i+1 }}</td>
            <td class=" capitalize">{{ v.chainName }}</td>
            <td>{{ v.v.name }}</td>
            <td><span v-if="v.signingInfo">{{ v.signingInfo.index_offset }}</span></td>
            <td>
              <div v-if="v.signingInfo && !v.signingInfo?.jailed_until.startsWith('1970')" class="text-xs flex flex-wrap">
                <div class="mt-1">{{ format.toLocaleDate(v.signingInfo?.jailed_until) }}</div>
                <div class="badge">{{ format.toDay(v.signingInfo.jailed_until, 'from') }}</div>
              </div>
            </td>
            <td class=" capitalize">{{ v.signingInfo?.tombstoned }}</td>
            <td><span v-if="v.signingInfo" class="badge " :class="color( v.signingInfo?.missed_blocks_counter)">{{ v.signingInfo?.missed_blocks_counter }}</span></td>
            <td class=""><RouterLink :to="`/${v.chainName}/uptime/#blocks`" class="btn btn-xs btn-primary">{{ $t('module.blocks') }}</RouterLink></td>
          </tr>
        </tbody>
      </table>
      </div>
    </div>
    <input type="checkbox" id="add-validator" class="modal-toggle" @change="initial" />
    <div class="modal">
      <div class="modal-box relative">
        <label for="add-validator" class="btn btn-sm btn-circle absolute right-2 top-2">✕</label>
        <h3 class="text-lg font-bold">{{ $t('uptime.add_validators') }}</h3>
          <div class="form-control my-5">
            <div class="input-group input-group-md">
              <input v-model="keyword" type="text" class="input w-full" :placeholder="$t('holdings.filter')">
            </div>
          </div>
        <div class="py-4 max-h-60 overflow-y-auto">
          
          <table class="table table-compact w-full hover">
            <thead>
              <tr><th>{{ $t('account.validator') }}</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="(v, i) in filterValidators">
                <td><label :for="v.operator_address"><div class=" w-full">{{ i+1 }}. {{ v.description.moniker }}</div></label></td>
                <td><input :id="v.operator_address" v-model="selected" class="checkbox" type="checkbox" :value="consensusPubkeyToHexAddress(v.consensus_pubkey)"/></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="modal-action">
          <label for="add-validator" class="btn btn-primary" @click="add">{{ $t('uptime.add') }}</label>
        </div>
      </div>
    </div>
    <div class="h-6"></div>
  </div>
</template>

