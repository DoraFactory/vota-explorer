<script setup lang="ts">
import PqcProgress from './components/PqcProgress.vue';
import TxDialog from './components/TxDialog.vue';
</script>

<template>
  <div>
    <RouterView />
    <TxDialog />
    <PqcProgress />
  </div>
</template>
