<script lang="ts" setup>
import { useMediaQuery } from '@vueuse/core';
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { pendingRoute, routeLoadFailed } from '@/router';
import { useDashboard } from '@/stores/useDashboard';
import { useBlockchain } from '@/stores';
import Glyph from '@/components/explorer/Glyph.vue';
import SectionMark from '@/components/explorer/SectionMark.vue';
import Popover from '@/components/explorer/Popover.vue';
import NavbarThemeSwitcher from './NavbarThemeSwitcher.vue';
import NavbarSearch from './NavbarSearch.vue';
import ChainProfile from './ChainProfile.vue';
import NavBarI18n from './NavBarI18n.vue';
import NavBarWallet from './NavBarWallet.vue';
import type { NavGroup, NavLink } from '../types';

useDashboard().initial();
const chain = useBlockchain();
const route = useRoute();
watch(() => chain.chainName, () => chain.initial(), { immediate: true });

const primary = ['module.dashboard', 'module.blocks', 'module.staking', 'module.governance', 'module.pqcauth'];
const links = computed(() => (chain.computedChainMenu[0] as NavGroup)?.children as NavLink[] || []);
const main = computed(() => primary.flatMap(key => links.value.filter(item => item.title === key)));
const more = computed(() => links.value.filter(item => !primary.includes(item.title)));
function selected(item: NavLink) {
  const path = item.to?.path;
  return route.path === path || route.path === path + '/' || (item.title !== 'module.dashboard' && route.path.startsWith(path + '/'));
}
const section = computed(() => links.value.find(selected));
const showHeading = computed(() => section.value && !['module.dashboard','module.pqcauth'].includes(section.value.title));
const small = useMediaQuery('(max-width: 760px)');
</script>
<template>
  <div class="v-shell">
    <header class="v-top">
      <div class="v-wrap v-bar">
        <RouterLink class="v-brand" to="/" aria-label="Dora Vota"><img src="../../assets/logo.svg" alt="" width="34" height="34" />Dora Vota</RouterLink>
        <nav class="v-nav">
          <RouterLink v-for="item in main" :key="item.title" :class="{ current: selected(item) }" :to="item.to">
            <img v-if="item.title === 'module.pqcauth'" class="v-signer-mark" src="../../assets/signer.png" alt="" width="20" height="20" />{{ $t(item.title) }}
          </RouterLink>
          <Popover class="v-more" :class="{ current: more.some(selected) }" :label="$t('explorer.more')">
            <template #trigger>{{ $t('explorer.more') }}<Glyph name="down" /></template>
            <RouterLink v-for="item in more" :key="item.title" :to="item.to">{{ $t(item.title) }}</RouterLink>
            <RouterLink to="/wallet/accounts">{{ $t('explorer.accounts') }}</RouterLink>
            <RouterLink to="/wallet/portfolio">{{ $t('explorer.portfolio') }}</RouterLink>
          </Popover>
        </nav>
        <div class="v-tools">
          <ChainProfile />
          <NavbarSearch v-if="!section || section.title === 'module.pqcauth'" />
          <NavBarI18n />
          <NavbarThemeSwitcher />
          <NavBarWallet />
          <Popover class="v-mobile" :label="$t('explorer.menu')">
            <template #trigger="{ open }"><Glyph :name="open ? 'close' : 'menu'" /></template>
            <RouterLink v-for="item in [...main, ...more]" :class="{ current: selected(item) }" :key="item.title" :to="item.to">
              <span class="inline-flex items-center gap-2"><img v-if="item.title === 'module.pqcauth'" class="v-signer-mark" src="../../assets/signer.png" alt="" width="20" height="20" />{{ $t(item.title) }}</span><Glyph name="right" />
            </RouterLink>
            <RouterLink to="/wallet/accounts">{{ $t('explorer.accounts') }}</RouterLink>
            <RouterLink to="/wallet/portfolio">{{ $t('explorer.portfolio') }}</RouterLink>
          </Popover>
        </div>
      </div>
      <div v-if="pendingRoute" class="v-route-progress" role="progressbar" :aria-label="$t('explorer.pageLoading')" />
    </header>
    <main :aria-busy="!!pendingRoute" class="v-wrap vota-page" :class="{ 'v-overview': section?.title === 'module.dashboard' }">
      <p v-if="routeLoadFailed" role="alert" class="v-card p-4 mb-4">{{ $t('explorer.pageError') }}</p>
      <div class="v-section-heading" v-if="section && showHeading">
        <h1><SectionMark :section="section.title" />{{ $t(section.title) }}</h1>
        <NavbarSearch :inline="!small" />
      </div>
      <RouterView :key="route.path" />
    </main>
    <footer class="v-wrap v-footer">
      <a href="https://dorafactory.org" target="_blank" rel="noopener noreferrer">
        <img src="../../assets/logo.svg" width="22" alt="" /> © {{ new Date().getFullYear() }} Dora Factory
      </a>
      <a href="https://twitter.com/DoraFactory" target="_blank" rel="noopener noreferrer">X <Glyph name="external"/></a>
      <a href="https://discord.com/invite/gKT5DsWwQ5" target="_blank" rel="noopener noreferrer">Discord <Glyph name="external"/></a>
    </footer>
  </div>
</template>
