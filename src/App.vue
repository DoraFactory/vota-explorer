<script setup lang="ts">
import { themeChange } from 'theme-change';
import { onMounted } from 'vue';
import PqcProgress from './components/PqcProgress.vue';
import TxDialog from './components/TxDialog.vue';

onMounted(() => {
  themeChange(false);
});
</script>

<template>
  <div>
    <RouterView />
    <TxDialog />
    <PqcProgress />
  </div>
</template>
