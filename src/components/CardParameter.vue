<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import Glyph from './explorer/Glyph.vue';
import { parameterText } from '@/libs/parameterDisplay';

defineProps<{
  title: string;
  icon: InstanceType<typeof Glyph>['$props']['name'];
  fields?: Record<string, unknown>;
  failed?: boolean;
}>();
const { t, te, locale } = useI18n();
const label = (key: string) => te('params.' + key) ? t('params.' + key) :
  key.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
</script>

<template>
  <section class="v-card parameter-card">
    <h2><i><Glyph :name="icon" /></i>{{ title }}</h2>
    <p v-if="failed" role="alert">{{ t('explorer.query_error',{section:title}) }}</p>
    <p v-else-if="!fields" role="status">{{ t('explorer.query_loading',{section:title}) }}</p>
    <dl v-else>
      <div v-for="(value,key) in fields" :key="key">
        <dt :title="key">{{ label(key) }}</dt>
        <dd v-if="typeof value === 'boolean'"><span :class="{ enabled:value }">{{ t(value ? 'params.enabled' : 'params.disabled') }}</span></dd>
        <dd v-else :class="{ identifier: ['git_commit','default_node_id','channels','rpc_address','listen_addr'].includes(key) }">{{ value === '' ? t('params.unset') : parameterText(key, value, locale === 'cn' ? 'zh-CN' : locale) }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.parameter-card { min-width:0; padding:0 var(--inset) 10px; }
.parameter-card h2,.parameter-card i,dl>div { display:flex; align-items:center; }
.parameter-card h2 { gap:12px; padding:19px 0; font-size:19px; }
.parameter-card i { width:34px; height:34px; justify-content:center; border-radius:11px; color:var(--accent); background:var(--soft); }
dl>div { border-top:1px solid var(--line); justify-content:space-between; padding:13px 0; gap:20px; font-size:14px; line-height:1.55; }
dt,p { color:var(--text-secondary); font-weight:500; overflow-wrap:anywhere; }
p { padding:12px 0; font-size:14px; }
dd { font-size:15px; font-weight:640; text-align:right; letter-spacing:-.012em; max-width:60%; overflow-wrap:anywhere; user-select:all; }
dd.identifier { font:13px/1.6 ui-monospace,monospace; }
dd span { display:inline-block; background:var(--raised); color:var(--text-secondary); padding:2px 10px; border-radius:8px; font-size:13px; }
dd span.enabled { color:var(--green); background:color-mix(in srgb,var(--green) 12%,transparent); }
@media(max-width:600px) {
  .parameter-card h2 { padding:16px 0; font-size:18px; }
  dl>div { gap:12px; }
  dd { font-size:14px; }
  dl>div:has(.identifier) { display:block; }
  dd.identifier { max-width:none; text-align:left; margin-top:5px; }
}
</style>
