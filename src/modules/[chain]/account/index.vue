<script lang="ts" setup>
import { computed, ref } from '@vue/reactivity';
import { useBaseStore, useBlockchain, useFormatter } from '@/stores';
import { PageRequest, type AuthAccount, type Pagination } from '@/types';
import { onMounted } from 'vue';
import PaginationBar from '@/components/PaginationBar.vue';
const props = defineProps(['chain']);

const chainStore = useBlockchain()

const accounts = ref([] as AuthAccount[])
const pageRequest = ref(new PageRequest())
const pageResponse = ref({} as Pagination)

onMounted(() => {
  pageload(1)
});

function pageload(p: number) {
  pageRequest.value.setPage(p)
  chainStore.rpc.getAuthAccounts(pageRequest.value).then(x => {
    accounts.value = x.accounts
    pageResponse.value = x.pagination
  });
}

function showType(v: string) {
    return v.replace("/cosmos.auth.v1beta1.", "")
}
function findField(v: any, field: string) {
    if(!v || Array.isArray(v) || typeof v === 'string') return null
    const fields = Object.keys(v)
    if(fields.includes(field)) {
        return v[field]
    }
    for(let i= 0; i < fields.length; i++) {
        const re: any = findField(v[fields[i]], field)
        if(re) return re
    }
}
function showAddress(v: any) {
    return findField(v, 'address')
}
function showAccountNumber(v: any) {
    return findField(v, 'account_number')
}
function showSequence(v: any) {
    return findField(v, 'sequence')
}
function showPubkey(v: any) {
    return findField(v, 'pub_key')
}

</script>
<template>
    <div class="v-section-heading"><h1>{{ $t('holdings.chainAccounts') }}</h1></div>
    <div class="v-card overflow-x-auto">
        <table class="table table-compact w-full">
            <thead>
                <tr>
                    <th>{{ $t('account.type') }}</th>
                    <th>{{ $t('account.address') }}</th>
                    <th>{{ $t('account.acc_num') }}</th>
                    <th>{{ $t('account.sequence') }}</th>
                    <th>{{ $t('account.pub_key') }}</th>
                </tr>
            </thead>
            <tr v-for="acc in accounts">
                <td>{{ showType(acc['@type']) }}</td>
                <td><RouterLink class="v-link" :to="`/${chain}/account/${showAddress(acc)}`">{{ showAddress(acc) }}</RouterLink></td>
                <td>{{ showAccountNumber(acc) }}</td>
                <td>{{ showSequence(acc) }}</td>
                <td><details v-if="showPubkey(acc)"><summary class="cursor-pointer text-primary">{{ showPubkey(acc)['@type'] }}</summary>
                  <pre class="bg-base-200 p-3 rounded-xl max-w-xs whitespace-pre-wrap break-all">{{ showPubkey(acc) }}</pre></details><span v-else>—</span></td>
            </tr>
        </table>
        <PaginationBar :limit="pageRequest.limit" :total="pageResponse.total" :callback="pageload" />
    </div>
</template>
