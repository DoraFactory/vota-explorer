<script lang="ts" setup>
import { Icon } from '@iconify/vue';
import { ref } from 'vue';
import { useRouter } from 'vue-router';

import { useBlockchain } from '@/stores';
import { useI18n } from 'vue-i18n';
import { decodeAddress } from '@/libs/address';
const { t } = useI18n();
const vueRouters = useRouter();
const blockStore = useBlockchain();
let searchModalShow = ref(false);
let searchQuery = ref('');
let errorMessage = ref('');

function closeSearchModal() {
  searchModalShow.value = false;
}
function openSearchModal() {
  searchQuery.value = '';
  errorMessage.value = '';
  searchModalShow.value = true;
}

async function confirm() {
  errorMessage.value = '';
  const key = searchQuery.value.trim();
  const current = blockStore.current?.chainName;
  const prefix = blockStore.current?.bech32Prefix;
  let section: string;
  let target = key;
  if (/^[0-9a-f]{64}$/i.test(key)) {
    section = 'tx';
    target = key.toUpperCase();
  } else if (/^[1-9]\d{0,18}$/.test(key)) {
    section = 'block';
  } else {
    try {
      const decoded = decodeAddress(key);
      if (decoded.prefix === prefix && [20, 32].includes(decoded.data.length)) section = 'account';
      else if (decoded.prefix === prefix + 'valoper' && decoded.data.length === 20) section = 'staking';
      else throw new Error('Invalid address');
      target = key.toLowerCase();
    } catch {
      errorMessage.value = t('explorer.invalid_search');
      return;
    }
  }
  const path = `/${current}/${section}/${target}`;
  if (vueRouters.currentRoute.value.path !== path) await vueRouters.push(path);
  closeSearchModal();
}
</script>
<template>
  <div>
    <button
      class="btn btn-ghost btn-circle btn-sm mx-1"
      aria-label="Search"
      @click="openSearchModal"
    >
      <Icon
        icon="mdi:magnify"
        class="text-2xl text-gray-500 dark:text-gray-400"
      />
    </button>

    <!-- modal -->
    <div
      v-if="searchModalShow"
      class="cursor-pointer modal !pointer-events-auto !opacity-100 !visible"
      @click="closeSearchModal"
    >
      <form
        class="relative modal-box cursor-default"
        @click.stop
        @submit.prevent="confirm"
      >
        <!-- header -->
        <div class="flex items-center justify-between">
          <div
            class="text-lg font-bold flex flex-col md:!flex-row justify-between items-baseline"
          >
            <span class="mr-2">Search</span>
            <span class="capitalize text-sm md:!text-base"
              >Height / Transaction / Account or Validator Address</span
            >
          </div>
          <label
            htmlFor="modal-pool-modal"
            class="cursor-pointer"
            @click="closeSearchModal"
          >
            <Icon
              icon="zondicons:close-outline"
              class="text-2xl text-gray-500 dark:text-gray-400"
            />
          </label>
        </div>
        <!-- body -->
        <div class="mt-4">
          <div class="">
            <input
              class="input flex-1 w-full !input-bordered"
              v-model="searchQuery"
              placeholder="Height / Transaction / Account or Validator Address"
            />
            <div
              class="mt-2 text-right text-sm text-error"
              v-show="errorMessage"
            >
              {{ errorMessage }}
            </div>
          </div>
        </div>
        <!-- foot -->
        <div class="mt-6">
          <button type="submit" class="w-full btn btn-primary">
            Confirm
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
