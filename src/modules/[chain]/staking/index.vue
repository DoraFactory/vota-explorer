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
import type { Key, SlashingParam, Validator,SigningInfo } from '@/types';
import { formatSeconds}  from '@/libs/utils';
import { consensusPubkeyToHexAddress, valconsToBase64 } from '@/libs';


const staking = useStakingStore();
const base = useBaseStore();
const format = useFormatter();
const dialog = useTxDialog();
const chainStore = useBlockchain();
const mintStore = useMintStore()
const walletStore = useWalletStore();

const cache = JSON.parse(localStorage.getItem('avatars') || '{}');
const avatars = ref(cache || {});
const latest = ref({} as Record<string, number>);
const yesterday = ref({} as Record<string, number>);
const tab = ref('active');
const unbondList = ref([] as Validator[]);
const slashing =ref({} as SlashingParam);
const signingInfo = ref({} as Record<string, SigningInfo>);
const delegatedValidators = computed(() => {
    return new Set(
        walletStore.delegations.map((item) => item.delegation.validator_address)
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
    if (walletStore.currentAddress) {
        walletStore.loadMyAsset();
    }
});

watch(
    () => walletStore.currentAddress,
    (address) => {
        if (address) {
            walletStore.loadMyAsset();
        }
    },
    { immediate: false }
);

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

const list = computed(() => {
    if (tab.value === 'active') {
        return staking.validators.map((x, i) => ({v: x, rank: calculateRank(i), logo: logo(x.description.identity)}));
    } else if (tab.value === 'featured') {
        const endpoint = chainStore.current?.endpoints?.rest?.map(x => x.provider)
        if(endpoint) {
            endpoint.push('ping')
            return staking.validators
                .filter(x => isFeatured(endpoint, x.description))
                .map((x, i) => ({v: x, rank: 'primary', logo: logo(x.description.identity)}));
        }
        return []        
    }
    return unbondList.value.map((x, i) => ({v: x, rank: 'primary', logo: logo(x.description.identity)}));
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
                                if (uri) {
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
loadAvatars();
</script>
<template>
<div>
    <div class="v-card staking-stats">
        <div class="flex">
            <span>
                <div class="relative w-9 h-9 rounded overflow-hidden flex items-center justify-center mr-2">
                    <Icon class="text-success" icon="mdi:trending-up" size="32" />
                    <div class="absolute top-0 left-0 bottom-0 right-0 opacity-20 bg-success"></div>
                </div>
            </span>
            <span>
                <div class="font-bold">{{ mintStore.loaded ? format.percent(mintStore.inflation) : '—' }}</div>
                <div class="text-xs">{{ $t('staking.inflation') }}</div>
            </span>
        </div>
        <div class="flex">
            <span>
                <div class="relative w-9 h-9 rounded overflow-hidden flex items-center justify-center mr-2">
                    <Icon class="text-primary" icon="mdi:lock-open-outline" size="32" />
                    <div class="absolute top-0 left-0 bottom-0 right-0 opacity-20 bg-primary"></div>
                </div>
            </span>
            <span>
                <div class="font-bold">{{ formatSeconds(staking.params?.unbonding_time) }}</div>
                <div class="text-xs">{{ $t('staking.unbonding_time') }}</div>
            </span>
        </div> 
        <div class="flex">
            <span>
                <div class="relative w-9 h-9 rounded overflow-hidden flex items-center justify-center mr-2">
                    <Icon class="text-error" icon="mdi:alert-octagon-outline" size="32" />
                    <div class="absolute top-0 left-0 bottom-0 right-0 opacity-20 bg-error"></div>
                </div>
            </span>
            <span>
            <div class="font-bold">{{ format.percent(slashing.slash_fraction_double_sign) }}</div>
            <div class="text-xs">{{ $t('staking.double_sign_slashing') }}</div>
            </span>
        </div> 
        <div class="flex">
            <span>
                <div class="relative w-9 h-9 rounded overflow-hidden flex items-center justify-center mr-2">
                    <Icon class="text-error" icon="mdi:pause" size="32" />
                    <div class="absolute top-0 left-0 bottom-0 right-0 opacity-20 bg-error"></div>
                </div>
            </span>
            <span>
            <div class="font-bold">{{ format.percent(slashing.slash_fraction_downtime) }}</div>
            <div class="text-xs">{{ $t('staking.downtime_slashing') }}</div>
            </span>
        </div>  
    </div>

    <div>
        <div class="flex items-center justify-between py-1">
            <div class="tabs tabs-boxed bg-transparent">
                <button
                    class="tab text-gray-400"
                    :class="{ 'tab-active': tab === 'featured' }"
                    @click="tab = 'featured'"
                    >{{ $t('staking.popular') }}</button>
                <button
                    class="tab text-gray-400"
                    :class="{ 'tab-active': tab === 'active' }"
                    @click="tab = 'active'"
                    >{{ $t('staking.active') }}</button>
                <button
                    class="tab text-gray-400"
                    :class="{ 'tab-active': tab === 'inactive' }"
                    @click="tab = 'inactive'"
                    >{{ $t('staking.inactive') }}</button>
            </div>

            <div class="text-lg font-semibold">
                {{ list.length }}/{{ staking.params.max_validators }}
            </div>
        </div>

        <div class="bg-base-100 px-4 pt-3 pb-4 rounded shadow">
            <div class="overflow-x-auto">
                <table class="table staking-table w-full">
                    <thead>
                        <tr>
                            <th
                                scope="col"
                                class="uppercase"
                                style="width: 3rem; position: relative"
                            >
                            {{ $t('staking.rank') }}    
                            </th>
                            <th scope="col" class="uppercase">{{ $t('staking.validator') }}</th>
                            <th scope="col" class="text-right uppercase">{{ $t('staking.voting_power') }}</th>
                            <th scope="col" class="text-right cursor-pointer">
                                <div class="tooltip tooltip-info tooltip-bottom before:max-w-[30rem] inline-flex items-center" 
                                    :data-tip="`Uptime is calculated in a ${slashing.signed_blocks_window}-block signed window.`">
                                    <span>{{ $t('module.uptime') }}</span>
                                    <Icon icon="material-symbols:info-outline" />
                                </div>
                            </th>
                            <th scope="col" class="text-right uppercase">{{ $t('staking.commission') }}</th>
                            <th scope="col" class="text-center uppercase">{{ $t('staking.actions') }}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for="({v, rank, logo}, i) in list"
                            :key="v.operator_address"
                            class="hover:bg-gray-100 dark:hover:bg-[#384059]"
                        >
                            <!-- 👉 rank -->
                            <td>
                                <div
                                    class="text-xs truncate relative px-2 py-1 rounded-full w-fit"
                                    :class="`text-${rank}`"
                                >
                                    <span
                                        class="inset-x-0 inset-y-0 opacity-10 absolute"
                                        :class="`bg-${rank}`"
                                    ></span>
                                    {{ i + 1 }}
                                </div>
                            </td>
                            <!-- 👉 Validator -->
                            <td>
                                <div
                                    class="flex items-center overflow-hidden"
                                    style="max-width: 300px"
                                >
                                    <div
                                        class="avatar mr-4 relative w-8 h-8 rounded-full overflow-hidden"
                                    >
                                        <div
                                            class="w-8 h-8 rounded-full bg-gray-400 absolute opacity-10"
                                        ></div>
                                        <div class="w-8 h-8 rounded-full">
                                            <img
                                                v-if="logo"
                                                :src="logo"
                                                class="object-contain"
                                            />
                                            <span v-else class="validator-letter">{{ v.description?.moniker?.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() || '•' }}</span>
                                        </div>
                                    </div>

                                    <div class="flex flex-col min-w-0">
                                        <span class="text-sm font-medium hover:text-primary truncate">
                                            <RouterLink
                                                :to="{
                                                    name: 'chain-staking-validator',
                                                    params: {
                                                        validator:
                                                            v.operator_address,
                                                    },
                                                }"
                                                class="font-weight-medium"
                                            >
                                                {{ v.description?.moniker }}
                                            </RouterLink>
                                        </span>
                                        <span class="text-xs text-secondary truncate">{{
                                            v.description?.website ||
                                            v.description?.identity ||
                                            '-'
                                        }}</span>
                                    </div>
                                </div>
                            </td>

                            <!-- 👉 Voting Power -->
                            <td class="text-right" :data-label="$t('staking.voting_power')">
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
                                    <span class="text-xs">{{
                                        format.calculatePercent(
                                            v.delegator_shares,
                                            staking.totalPower
                                        )
                                    }}</span>
                                </div>
                            </td>
                            <!-- 👉 get uptime -->
                            <td
                                class="text-right text-sm" :data-label="$t('module.uptime')"
                            >
                                {{ uptimeText(v.consensus_pubkey) }}
                            </td>
                            <!-- 👉 commission -->
                            <td class="text-right text-xs" :data-label="$t('staking.commission')">
                                {{
                                    format.formatCommissionRate(
                                        v.commission?.commission_rates?.rate
                                    )
                                }}
                            </td>
                            <!-- 👉 Action -->
                            <td class="text-center">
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
                                        class="btn btn-xs btn-primary rounded-sm capitalize"
                                        @click="
                                            dialog.open('redelegate', {
                                                validator_address:
                                                    v.operator_address,
                                            })
                                        "
                                        >{{ $t('account.btn_redelegate') }}</label
                                    >
                                    <label
                                        for="delegate"
                                        class="btn btn-xs btn-primary rounded-sm capitalize"
                                        @click="
                                            dialog.open('delegate', {
                                                validator_address:
                                                    v.operator_address,
                                            })
                                        "
                                        >{{ $t('account.btn_delegate') }}</label
                                    >
                                </div>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div class="divider"></div>
            <div class="flex flex-row items-center">
                <div
                    class="text-xs truncate relative py-2 px-4 rounded-md w-fit text-error mr-2"
                >
                    <span
                        class="inset-x-0 inset-y-0 opacity-10 absolute bg-error"
                    ></span>
                    {{ $t('staking.top') }} 33%
                </div>
                <div
                    class="text-xs truncate relative py-2 px-4 rounded-md w-fit text-warning"
                >
                    <span
                        class="inset-x-0 inset-y-0 opacity-10 absolute bg-warning"
                    ></span>
                    {{ $t('staking.top') }} 67%
                </div>
                <div class="text-xs hidden md:!block pl-2">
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
.staking-stats { display:grid; grid-template-columns:repeat(4,1fr); gap:18px; padding:24px; }
.staking-stats .flex { gap:6px; align-items:center; }
.staking-stats .font-bold { font-weight:600; font-size:18px; }
.staking-stats .text-xs { color:var(--text-secondary); }
.staking-stats .rounded { border-radius:12px; width:42px; height:42px; }
.staking-stats svg { width:20px; height:20px; }
.validator-letter { display:grid; place-items:center; width:32px; height:32px; color:var(--accent); background:var(--soft); font-weight:600; }
.staking-table .btn { padding:0 12px; height:34px; min-height:34px; font-size:13px; color:var(--accent); background:var(--soft); border-color:transparent; }
.staking-table .btn:hover { color:#20140d; }
@media(max-width:820px) {
  .staking-stats { grid-template-columns:repeat(2,1fr); padding:16px; }
  .staking-stats .rounded { margin-right:2px; width:30px; height:30px; }
  .staking-stats .font-bold { font-size:15px; }
  .staking-table th,.staking-table td { padding:12px 8px; }
  .staking-table td:nth-child(2)>div { max-width:142px !important; }
  .staking-table .avatar { display:none; }
}
@media(max-width:680px) {
  .staking-table,.staking-table tbody { display:block; }
  .staking-table thead { display:none; }
  .staking-table tr { display:grid; grid-template-columns:34px 1fr 1fr auto; align-items:center; padding:14px 0; gap:10px 0; }
  .staking-table tr+tr { border-top:1px solid var(--line); }
  .staking-table tr td { padding:0; border:none; font-size:13px; min-width:0; }
  .staking-table td:nth-child(2) { grid-column:2/4; }
  .staking-table td:nth-child(6) { grid-area:1/4; }
  .staking-table td:nth-child(6)>div { flex-direction:column; }
  .staking-table td:nth-child(3) { grid-column:1/3; text-align:left; }
  .staking-table td h6 { font-size:12px; white-space:normal; overflow-wrap:anywhere; }
  .staking-table td[data-label] { align-self:start; }
  .staking-table td[data-label]::before { content:attr(data-label); display:block; color:var(--muted); font-size:11px; margin-bottom:2px; }
  .staking-table td:nth-child(4) { text-align:center; }
  .staking-table .btn { padding-inline:8px; }
}
</style>
