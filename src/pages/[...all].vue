<template>
  <div class="v-card missing">
    <strong>404</strong>
    <h2>{{ $t('holdings.missing') }}</h2>
    <RouterLink class="v-primary" to="/">{{ $t('holdings.back') }}</RouterLink>
  </div>
</template>
<style scoped>
.missing { display:grid; justify-items:center; gap:20px; padding:9vh 20px; }
strong { font-size:clamp(64px,9vw,120px); line-height:1; letter-spacing:-.06em; color:var(--accent); }
</style>
