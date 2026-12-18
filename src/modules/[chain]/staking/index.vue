<script lang="ts" setup>
import {
    useBaseStore,
    useBlockchain,
    useFormatter,
    useMintStore,
    useStakingStore,
    useTxDialog,
    useWalletStore,
} from '@/stores';
import { computed } from '@vue/reactivity';
import { onMounted, ref, watch } from 'vue';
import { Icon } from '@iconify/vue';
import { useI18n } from 'vue-i18n';
import ConsensusKeyBadge from '@/components/explorer/ConsensusKeyBadge.vue';
import SegmentedControl from '@/components/explorer/SegmentedControl.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import type { Key, SlashingParam, Validator,SigningInfo } from '@/types';
import { durationLabel } from '@/components/explorer/duration';
import { consensusPubkeyToHexAddress, valconsToBase64 } from '@/libs';


const staking = useStakingStore();
const base = useBaseStore();
const format = useFormatter();
const dialog = useTxDialog();
const chainStore = useBlockchain();
const mintStore = useMintStore()
const walletStore = useWalletStore();
const { locale } = useI18n();
const unbondingPeriod = computed(() => durationLabel(staking.params?.unbonding_time, locale.value));

const cache = JSON.parse(localStorage.getItem('avatars') || '{}');
const avatars = ref(cache || {});
const latest = ref({} as Record<string, number>);
const yesterday = ref({} as Record<string, number>);
const tab = ref('active');
const keyword = ref('');
const sortBy = ref<'power' | 'uptime' | 'commission'>('power');
const sortDir = ref<'desc' | 'asc'>('desc');
const unbondList = ref([] as Validator[]);
const slashing =ref({} as SlashingParam);
const signingInfo = ref({} as Record<string, SigningInfo>);
const delegatedValidators = computed(() => {
    return new Set(
        (walletStore.assetState === 'ready' ? walletStore.delegations : []).map((item) => item.delegation.validator_address)
    );
});


onMounted(() => {
    staking.fetchInacitveValdiators().then((res) => {
        unbondList.value = res;
    });
    chainStore.rpc.getSlashingParams().then(res => {
        slashing.value = res.params
    })
    chainStore.rpc.getSlashingSigningInfos().then((x) => {
    x.info?.forEach((i) => {
      signingInfo.value[valconsToBase64(i.address)] = i;
    });
  });
});

watch(() => [walletStore.currentAddress, chainStore.endpoint.address], () => walletStore.loadMyAsset(), { immediate: true });

async function fetchChange() {
    let page = 0;

    let height = Number(base.latest?.block?.header?.height || 0);
    if (height > 14400) {
        height -= 14400;
    } else {
        height = 1;
    }
    // voting power in 24h ago
    while (page < staking.validators.length && height > 0) {
        await base.fetchValidatorByHeight(height, page).then((x) => {
            x.validators.forEach((v) => {
                yesterday.value[v.pub_key.key] = Number(v.voting_power);
            });
        });
        page += 100;
    }

    page = 0;
    // voting power for now
    while (page < staking.validators.length) {
        await base.fetchLatestValidators(page).then((x) => {
            x.validators.forEach((v) => {
                latest.value[v.pub_key.key] = Number(v.voting_power);
            });
        });
        page += 100;
    }
}

const changes = computed(() => {
    const changes = {} as Record<string, number>;
    Object.keys(latest.value).forEach((k) => {
        const l = latest.value[k] || 0;
        const y = yesterday.value[k] || 0;
        changes[k] = l - y;
    });
    return changes;
});

const change24 = (key: Key) => {
    const txt = key.key;
    // const n: number = latest.value[txt];
    // const o: number = yesterday.value[txt];
    // // console.log( txt, n, o)
    // return n > 0 && o > 0 ? n - o : 0;
    return changes.value[txt];
};

const uptimeText = (key?: Key) => {
    if (!key) return '';
    if (tab.value != 'active') return '--';
    if (!signingInfo.value[consensusPubkeyToHexAddress(key)]) return '—';
    if (!Number(slashing.value.signed_blocks_window)) return '—';
    const mc = signingInfo.value[consensusPubkeyToHexAddress(key)].missed_blocks_counter
    const ut = 1-Number(mc)/Number(slashing.value.signed_blocks_window);
    return format.percent(ut);
};

const change24Text = (key?: Key) => {
    if (!key) return '';
    const v = change24(key);
    return v && v !== 0 ? format.showTokenChanges(v) : '';
};

const change24Color = (key?: Key) => {
    if (!key) return '';
    const v = change24(key);
    if (v > 0) return 'text-success';
    if (v < 0) return 'text-error';
};

const canRedelegate = (validatorAddress: string) => {
    return tab.value === 'inactive' && delegatedValidators.value.has(validatorAddress);
};

const calculateRank = function (position: number) {
    let sum = 0;
    for (let i = 0; i < position; i++) {
        sum += Number(staking.validators[i]?.delegator_shares);
    }
    const percent = sum / staking.totalPower;

    switch (true) {
        case tab.value === 'active' && percent < 0.33:
            return 'error';
        case tab.value === 'active' && percent < 0.67:
            return 'warning';
        default:
            return 'primary';
    }
};

function isFeatured(endpoints: string[], who?: {website?: string, moniker: string }) {
    if(!endpoints || !who) return false
    return endpoints.findIndex(x => who.website && who.website?.substring(0, who.website?.lastIndexOf('.')).endsWith(x) || who?.moniker?.toLowerCase().search(x.toLowerCase()) > -1) > -1
}

function toggleSort(column: 'power' | 'uptime' | 'commission') {
    if (sortBy.value === column) {
        sortDir.value = sortDir.value === 'desc' ? 'asc' : 'desc';
    } else {
        sortBy.value = column;
        sortDir.value = column === 'commission' ? 'asc' : 'desc';
    }
}

const uptimeRatio = (key?: Key) => {
    if (!key || tab.value !== 'active') return -1;
    const info = signingInfo.value[consensusPubkeyToHexAddress(key)];
    const win = Number(slashing.value.signed_blocks_window);
    if (!info || !win) return -1;
    return 1 - Number(info.missed_blocks_counter) / win;
};

const list = computed(() => {
    let baseList: { v: Validator; rank: string; logo: string; baseRank: number }[] = [];
    if (tab.value === 'active') {
        baseList = staking.validators.map((x, i) => ({ v: x, rank: calculateRank(i), logo: logo(x.description.identity), baseRank: i + 1 }));
    } else if (tab.value === 'featured') {
        const endpoint = chainStore.current?.endpoints?.rest?.map(x => x.provider);
        if (endpoint) {
            endpoint.push('ping');
            baseList = staking.validators
                .filter(x => isFeatured(endpoint, x.description))
                .map((x, i) => ({ v: x, rank: 'primary', logo: logo(x.description.identity), baseRank: i + 1 }));
        }
    } else {
        baseList = unbondList.value.map((x, i) => ({ v: x, rank: 'primary', logo: logo(x.description.identity), baseRank: i + 1 }));
    }

    const q = keyword.value.trim().toLowerCase();
    const filtered = q
        ? baseList.filter(({ v }) =>
            (v.description?.moniker || '').toLowerCase().includes(q) ||
            (v.operator_address || '').toLowerCase().includes(q) ||
            (v.description?.website || '').toLowerCase().includes(q)
        )
        : baseList;

    if (sortBy.value === 'power' && sortDir.value === 'desc') return filtered;

    const dir = sortDir.value === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
        if (sortBy.value === 'power') {
            return (Number(a.v.delegator_shares || 0) - Number(b.v.delegator_shares || 0)) * dir;
        }
        if (sortBy.value === 'commission') {
            return (Number(a.v.commission?.commission_rates?.rate || 0) - Number(b.v.commission?.commission_rates?.rate || 0)) * dir;
        }
        return (uptimeRatio(a.v.consensus_pubkey) - uptimeRatio(b.v.consensus_pubkey)) * dir;
    });
});

const loadAvatars = () => {
    // fetch avatar from keybase
    let promise = Promise.resolve();
    staking.validators.forEach((item) => {
        promise = promise.then(
            () =>
                new Promise((resolve) => {
                    const identity = item.description?.identity;
                    if (identity && !avatars.value[identity]) {
                        staking.keybase(identity).then((d) => {
                            if (Array.isArray(d.them) && d.them.length > 0) {
                                const uri = String(
                                    d.them[0]?.pictures?.primary?.url
                                ).replace(
                                    'https://s3.amazonaws.com/keybase_processed_uploads/',
                                    ''
                                );
                                if (uri && uri !== 'undefined') {
                                    avatars.value[identity] = uri;
                                    localStorage.setItem(
                                        'avatars',
                                        JSON.stringify(avatars.value)
                                    );
                                }
                            }
                            resolve();
                        }).catch(() => resolve());
                    } else {
                        resolve();
                    }
                })
        );
    });
};

const logo = (identity?: string) => {
    if (!identity || !avatars.value[identity]) return '';
    const url = avatars.value[identity] || '';
    return url.startsWith('http')
        ? url
        : `https://s3.amazonaws.com/keybase_processed_uploads/${url}`;
};

fetchChange();
// A direct link can open this page before the first validator response.
watch(() => staking.validators.length > 0, (ready) => {
    if (ready) loadAvatars();
}, { immediate: true });
</script>
<template>
<div>
    <dl class="v-card staking-stats">
        <div>
            <dt><Glyph name="chart" />{{ $t('staking.inflation') }}</dt>
            <dd>{{ mintStore.loaded ? format.percent(mintStore.inflation) : '—' }}</dd>
        </div>
        <div>
            <dt><Glyph name="clock" />{{ $t('staking.unbonding_time') }}</dt>
            <dd>{{ unbondingPeriod }}</dd>
        </div>
        <div>
            <dt><Glyph name="layers" />{{ $t('staking.double_sign_slashing') }}</dt>
            <dd>{{ format.percent(slashing.slash_fraction_double_sign) }}</dd>
        </div>
        <div>
            <dt><Glyph name="activity" />{{ $t('staking.downtime_slashing') }}</dt>
            <dd>{{ format.percent(slashing.slash_fraction_downtime) }}</dd>
        </div>
    </dl>

    <div>
        <div class="validator-toolbar">
            <SegmentedControl :aria-label="$t('module.staking')">
                <button v-for="(label, name) in { featured: 'popular', active: 'active', inactive: 'inactive' }"
                    :key="name" class="tab" :class="{ 'tab-active': tab === name }"
                    :aria-pressed="tab === name" @click="tab = name">
                    {{ $t(`staking.${label}`) }}
                </button>
            </SegmentedControl>
            <div class="toolbar-right">
                <label class="validator-filter">
                    <Glyph name="search" />
                    <input
                        v-model.trim="keyword"
                        type="search"
                        :aria-label="$t('staking.filter_placeholder')"
                        :placeholder="$t('staking.filter_placeholder')"
                    />
                </label>
                <span class="validator-count" aria-live="polite">
                    <Glyph name="nodes" /><strong>{{ list.length }}</strong> / {{ staking.params.max_validators ?? '—' }}
                </span>
            </div>
        </div>

        <div class="v-card validator-list">
            <div class="overflow-x-auto">
                <table class="table staking-table w-full">
                    <thead>
                        <tr>
                            <th
                                scope="col"
                                style="width: 3.5rem; position: relative"
                            >
                            {{ $t('staking.rank') }}
                            </th>
                            <th scope="col">{{ $t('staking.validator') }}</th>
                            <th scope="col">{{ $t('staking.consensus_key') }}</th>
                            <th scope="col" class="text-right">
                                <button type="button" class="sort-btn" :class="{ active: sortBy === 'power' }" @click="toggleSort('power')">
                                    {{ $t('staking.voting_power') }}
                                    <span class="sort-arrow" aria-hidden="true">{{ sortBy === 'power' ? (sortDir === 'desc' ? '↓' : '↑') : '↕' }}</span>
                                </button>
                            </th>
                            <th scope="col" class="text-right">
                                <div class="inline-flex items-center justify-end gap-1">
                                    <button type="button" class="sort-btn" :class="{ active: sortBy === 'uptime' }" @click="toggleSort('uptime')">
                                        {{ $t('module.uptime') }}
                                        <span class="sort-arrow" aria-hidden="true">{{ sortBy === 'uptime' ? (sortDir === 'desc' ? '↓' : '↑') : '↕' }}</span>
                                    </button>
                                    <span class="tooltip tooltip-info tooltip-bottom before:max-w-[14rem] before:whitespace-normal inline-flex items-center"
                                        :data-tip="$t('staking.uptime_window_tip', { window: slashing.signed_blocks_window || '—' })">
                                        <Icon icon="material-symbols:info-outline" />
                                    </span>
                                </div>
                            </th>
                            <th scope="col" class="text-right">
                                <button type="button" class="sort-btn" :class="{ active: sortBy === 'commission' }" @click="toggleSort('commission')">
                                    {{ $t('staking.commission') }}
                                    <span class="sort-arrow" aria-hidden="true">{{ sortBy === 'commission' ? (sortDir === 'desc' ? '↓' : '↑') : '↕' }}</span>
                                </button>
                            </th>
                            <th scope="col" class="text-center">{{ $t('staking.actions') }}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-if="!list.length">
                            <td colspan="7" class="empty-validators">{{ $t('staking.no_matching_validators') }}</td>
                        </tr>
                        <tr
                            v-for="({v, rank, logo, baseRank}) in list"
                            :key="v.operator_address"
                        >
                            <td>
                                <span class="validator-rank" :class="`text-${rank}`">{{ baseRank }}</span>
                            </td>
                            <td>
                                <RouterLink class="validator-link"
                                    :to="{ name: 'chain-staking-validator', params: { validator: v.operator_address } }">
                                    <span class="validator-avatar" aria-hidden="true">
                                        {{ v.description?.moniker?.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() || '•' }}
                                        <img v-if="logo" :key="logo" :src="logo" alt="" loading="lazy"
                                            @load="($event.target as HTMLImageElement).classList.add('loaded')"
                                            @error="($event.target as HTMLImageElement).hidden = true" />
                                    </span>
                                    <span class="flex flex-col min-w-0">
                                        <strong class="truncate">{{ v.description?.moniker }}</strong>
                                        <span class="validator-site truncate">{{ v.description?.website || v.description?.identity }}</span>
                                    </span>
                                </RouterLink>
                            </td>
                            <td class="validator-algorithm">
                                <ConsensusKeyBadge :pubkey="v.consensus_pubkey" />
                            </td>
                            <!-- 👉 Voting Power -->
                            <td class="text-right validator-power" :data-label="$t('staking.voting_power')">
                                <div class="flex flex-col">
                                    <h6 class="text-sm font-weight-medium whitespace-nowrap ">
                                        {{
                                            format.formatToken(
                                                {
                                                    amount: parseInt(
                                                        v.tokens
                                                    ).toString(),
                                                    denom: staking.params
                                                        .bond_denom,
                                                },
                                                true,
                                                '0,0'
                                            )
                                        }}
                                    </h6>
                                    <span class="validator-share">
                                        <meter v-if="tab !== 'inactive' && staking.totalPower > 0"
                                            aria-hidden="true" min="0" :max="staking.totalPower" :value="Number(v.delegator_shares)" />
                                        {{ format.calculatePercent(
                                            v.delegator_shares,
                                            staking.totalPower
                                        )
                                    }}</span>
                                </div>
                            </td>
                            <!-- 👉 get uptime -->
                            <td
                                class="text-right text-sm validator-uptime" :data-label="$t('module.uptime')"
                            >
                                {{ uptimeText(v.consensus_pubkey) }}
                            </td>
                            <!-- 👉 commission -->
                            <td class="text-right text-sm" :data-label="$t('staking.commission')">
                                {{
                                    format.formatCommissionRate(
                                        v.commission?.commission_rates?.rate
                                    )
                                }}
                            </td>
                            <!-- 👉 Action -->
                            <td class="text-center validator-actions">
                                <div
                                    v-if="v.jailed"
                                    class="badge badge-error gap-2 text-white"
                                >
                                {{ $t('staking.jailed') }}
                                </div>
                                <div
                                    v-else
                                    class="flex items-center justify-center gap-2"
                                >
                                    <label
                                        v-if="canRedelegate(v.operator_address)"
                                        for="redelegate"
                                        class="stake-action" role="button" tabindex="0"
                                        @keydown.enter.prevent="($event.currentTarget as HTMLElement).click()"
                                        @keydown.space.prevent="($event.currentTarget as HTMLElement).click()"
                                        @click="
                                            dialog.open('redelegate', {
                                                validator_address:
                                                    v.operator_address,
                                            })
                                        "
                                        >{{ $t('account.btn_redelegate') }}</label>
                                    <label
                                        for="delegate"
                                        class="stake-action" role="button" tabindex="0"
                                        @keydown.enter.prevent="($event.currentTarget as HTMLElement).click()"
                                        @keydown.space.prevent="($event.currentTarget as HTMLElement).click()"
                                        @click="
                                            dialog.open('delegate', {
                                                validator_address:
                                                    v.operator_address,
                                            })
                                        "
                                        >{{ $t('account.btn_delegate') }}<Glyph name="arrow" /></label>
                                </div>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div class="validator-key flex flex-wrap items-center gap-2">
                <div
                    class="text-xs truncate relative py-1.5 px-3 rounded-md w-fit text-error"
                >
                    <span
                        class="inset-x-0 inset-y-0 opacity-10 absolute bg-error"
                    ></span>
                    {{ $t('staking.top') }} 33%
                </div>
                <div
                    class="text-xs truncate relative py-1.5 px-3 rounded-md w-fit text-warning"
                >
                    <span
                        class="inset-x-0 inset-y-0 opacity-10 absolute bg-warning"
                    ></span>
                    {{ $t('staking.top') }} 67%
                </div>
                <div class="text-xs text-secondary pl-1">
                    {{ $t('staking.description') }}
                </div>
            </div>
        </div>
    </div>
</div>
</template>

<route>
  {
    meta: {
      i18n: 'staking',
      order: 3
    }
  }
</route>

<style scoped>
.staking-stats, .validator-count, .staking-table {
    font-variant-numeric: tabular-nums;
}
.staking-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    padding: 24px 0;
}
.staking-stats > div {
    padding-inline: clamp(16px, 2.2vw, 36px);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border-inline-start: 1px solid var(--stroke);
}
.staking-stats > div:first-child { border: none; }
.staking-stats dt {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text-secondary);
    font-size: 13px;
    font-weight: 550;
    line-height: 1.35;
}
.staking-stats svg { width: 18px; height: 18px; flex: none; color: var(--accent); }
.staking-stats > div:first-child svg { color: var(--green); }
.staking-stats > div:nth-child(3) svg { color: #ee6775; }
.staking-stats > div:nth-child(4) svg { color: #9186fc; }
.staking-stats dd {
    font-size: clamp(23px, 2.2vw, 31px);
    line-height: 1.15;
    font-weight: 720;
    letter-spacing: -.04em;
    margin-top: 10px;
}
.validator-toolbar, .validator-count, .validator-link, .validator-share, .stake-action {
    display: flex;
    align-items: center;
}
.validator-toolbar { justify-content: space-between; gap: 12px; padding-block: 20px; flex-wrap: wrap; }
.toolbar-right { display: flex; align-items: center; gap: 14px; flex-wrap: nowrap; margin-left: auto; }
.validator-filter {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    min-height: 40px;
    width: 230px;
    max-width: 100%;
    flex: 0 1 230px;
    border-radius: 12px;
    background: var(--surface);
    border: 1px solid var(--stroke);
    color: var(--text-secondary);
    font-size: 13px;
}
.validator-filter:focus-within { border-color: var(--bright); box-shadow: 0 0 0 3px #ff8b301a; }
.validator-filter svg { width: 15px; height: 15px; flex: none; }
.validator-filter input { background: none; border: 0; outline: none; color: var(--text-main); width: 100%; min-width: 0; font: inherit; }
.validator-filter input::placeholder { color: var(--muted); }
.sort-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font: inherit;
    color: inherit;
    cursor: pointer;
    background: none;
    border: 0;
    padding: 0;
}
.sort-btn:hover, .sort-btn.active { color: var(--accent); }
.sort-arrow { font-size: 11px; opacity: 0.7; }
.sort-btn.active .sort-arrow { opacity: 1; }
.empty-validators { text-align: center; padding: 36px 16px !important; color: var(--muted); }
.validator-count { gap: 6px; font-size: 14px; color: var(--text-secondary); white-space: nowrap; }
.validator-count strong { font-size: 18px; color: var(--text-main); letter-spacing: -.035em; }
.validator-count svg { width: 18px; margin-right: 3px; }
.validator-list { overflow: hidden; }
.validator-key { padding: 16px 18px; border-top: 1px solid var(--line); }
.staking-table td { font-size: 14px; font-weight: 550; }
.validator-rank, .validator-avatar {
    display: grid;
    place-items: center;
    font-weight: 650;
    border-radius: 50%;
}
.validator-rank {
    width: 27px;
    height: 27px;
    margin: auto;
    font-size: 12px;
    background: color-mix(in srgb, currentColor 11%, transparent);
}
.validator-link { gap: 12px; max-width: min(300px, 22vw); }
.validator-avatar {
    position: relative;
    flex: none;
    overflow: hidden;
    width: 38px;
    height: 38px;
    color: var(--accent);
    background: var(--soft);
    box-shadow: 0 0 0 1px var(--stroke);
}
.validator-avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: var(--surface); opacity: 0; }
.validator-avatar img.loaded { opacity: 1; }
.validator-link strong { font-size: 15px; font-weight: 650; letter-spacing: -.018em; }
.validator-link:hover strong { color: var(--accent); }
.validator-site, .validator-share { font-size: 12px; font-weight: 450; color: var(--text-secondary); }
.validator-share { justify-content: flex-end; gap: 8px; line-height: 1.6; }
.validator-share meter {
    appearance: none;
    background: var(--stroke);
    width: 60px;
    height: 4px;
    border: 0;
    border-radius: 4px;
}
.validator-share meter::-webkit-meter-bar { background: var(--stroke); height: 4px; border: 0; border-radius: 4px; }
.validator-share meter::-webkit-meter-optimum-value { background: var(--bright); border-radius: 4px; }
.validator-share meter::-moz-meter-bar { background: var(--bright); border-radius: 4px; }
.stake-action {
    justify-content: center;
    gap: 6px;
    padding: 0 14px;
    min-height: 36px;
    font-size: 13px;
    font-weight: 650;
    line-height: 1;
    color: var(--accent);
    background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 10%, var(--soft)), var(--soft));
    border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent);
    border-radius: 999px;
    box-shadow: inset 0 1px #ffffff12;
    cursor: pointer;
    transition: color .18s, background-color .18s, box-shadow .18s, transform .18s;
}
.stake-action svg { width: 15px; transition: transform .18s; }
.stake-action:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
@media (hover: hover) {
    .stake-action:hover { background: var(--bright); color: #1d1006; box-shadow: 0 4px 16px #fc802b2b; }
    .stake-action:hover svg { transform: translateX(2px); }
}
.stake-action:active { transform: scale(.96); }
@media (max-width: 1080px) {
    .staking-table th, .staking-table td { padding: 14px 8px; }
    .validator-link { gap: 8px; }
    .staking-stats dt { font-size: 12px; }
    .validator-actions > div { flex-direction: column; }
}
@media (min-width: 821px) and (max-width: 980px) {
    .staking-table th, .staking-table td { padding-inline: 5px; }
    .validator-link { max-width: 17vw; }
    .validator-avatar { width: 30px; height: 30px; }
    .stake-action { padding-inline: 9px; }
    .stake-action svg { display: none; }
}
@media (max-width: 820px) {
    .staking-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 18px 0; row-gap: 22px; }
    .staking-stats > div:nth-child(odd) { border: none; }
    .staking-stats dd { margin-top: 6px; }
    .staking-stats dt { gap: 6px; }
    .staking-stats svg { width: 16px; height: 16px; }
    .staking-table, .staking-table tbody { display: block; }
    .staking-table thead { display: none; }
    .staking-table tr {
        display: grid;
        grid-template-columns: 30px 1.8fr 1fr minmax(22%, auto);
        align-items: center;
        padding: 18px 16px;
        row-gap: 4px;
    }
    .staking-table tr + tr { border-top: 1px solid var(--line); }
    .staking-table tr td { padding: 0; border: none; font-size: 14px; min-width: 0; }
    .validator-rank { width: 22px; height: 22px; font-size: 11px; margin: 0; }
    .validator-link { position: relative; max-width: none; margin-right: 8px; padding-left: 42px; }
    .validator-avatar { position: absolute; left: 0; top: 6px; width: 34px; height: 34px; }
    .validator-site { display: none; }
    .validator-share { justify-content: flex-start; }
    .staking-table td:first-child { grid-row: 1/3; }
    .staking-table td:nth-child(2) { grid-area: 1/2/2/4; align-self: end; }
    .staking-table tr .validator-algorithm { grid-area: 2/2/3/4; align-self: start; padding-left: 42px; line-height: 1; }
    .staking-table .validator-actions { grid-area: 1/4/3/5; justify-self: end; }
    .staking-table .validator-power { grid-column: 1/3; text-align: left; }
    .staking-table td h6 { font-size: 13px; white-space: normal; overflow-wrap: anywhere; }
    .staking-table td[data-label] { margin-top: 10px; align-self: start; line-height: 20px; }
    .staking-table td[data-label]::before {
        content: attr(data-label);
        display: block;
        color: var(--text-secondary);
        font-size: 11px;
        font-weight: 500;
        line-height: 16px;
        margin-bottom: 3px;
        white-space: normal;
    }
    .staking-table .validator-uptime { text-align: center; }
    .stake-action { min-height: 40px; padding-inline: 12px; }
}
@media (max-width: 640px) {
    .toolbar-right { width: 100%; margin-left: 0; }
    .validator-filter { flex: 1 1 auto; width: auto; }
}
@media (max-width: 480px) {
    .validator-count { gap: 3px; font-size: 13px; }
    .validator-count strong { font-size: 16px; }
    .validator-count svg { display: none; }
    .validator-toolbar { gap: 18px; }
    .staking-table td[data-label]::before { font-size: 12px; }
    .validator-toolbar .v-segments { max-width: 255px; }
}
@media (max-width: 370px) {
    .staking-stats > div { padding-inline: 12px; }
    .staking-table tr { padding-inline: 12px; }
    .validator-toolbar { gap: 9px; }
    .staking-table td[data-label]::before { font-size: 11px; }
    .stake-action svg { display: none; }
}
</style>
