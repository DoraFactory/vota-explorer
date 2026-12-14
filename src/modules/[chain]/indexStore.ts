import {
  useBlockchain,
  useCoingecko,
  useBaseStore,
  useBankStore,
  useFormatter,
  useGovStore,
} from "@/stores";
import { useDistributionStore } from "@/stores/useDistributionStore";
import { useMintStore } from "@/stores/useMintStore";
import { useStakingStore } from "@/stores/useStakingStore";
import type { Coin, Tally } from "@/types";
import { defineStore } from "pinia";

export const useIndexModule = defineStore("module-index", {
  state: () => {
    return {
      coinInfo: {
        id: "",
        last_updated: "",
        market_data: {
          price_change_percentage_24h: 0,
        },
      },
      communityPool: [] as { amount: string; denom: string }[],
      tally: {} as Record<string, Tally>,
    };
  },
  getters: {
    blockchain() {
      const chain = useBlockchain();
      return chain.current;
    },
    coingecko() {
      return useCoingecko();
    },
    bankStore() {
      return useBankStore();
    },
    pool() {
      const staking = useStakingStore();
      return staking.pool;
    },

    proposals() {
      const gov = useGovStore();
      return gov.proposals["2"];
    },

    stats() {
      const base = useBaseStore();
      const bank = useBankStore();
      const staking = useStakingStore();
      const mintStore = useMintStore();
      const formatter = useFormatter();

      return [
        {
          title: "Height",
          color: "primary",
          icon: "mdi-pound",
          stats: String(base?.latest?.block?.header?.height || 0),
          change: 0,
        },
        {
          title: "Validators",
          color: "error",
          icon: "mdi-human-queue",
          stats: String(
            base?.latest?.block?.last_commit?.signatures.length || 0
          ),
          change: 0,
        },
        {
          title: 'Max Supply',
          color: 'success',
          icon: 'mdi-currency-usd',
          stats: formatter.formatTokenAmount(bank.supply),
          change: 0,
        },
        {
          title: 'Circulating Supply',
          color: 'success',
          icon: 'mdi-currency-usd',
          stats: formatter.formatTokenAmount(bank.circulateSupply),
          change: 0,
        },
        {
          title: 'Bonded Tokens',
          color: 'warning',
          icon: 'mdi-lock',
          stats: formatter.formatTokenAmount({
            // @ts-ignore
            amount: this.pool.bonded_tokens,
            denom: staking.params.bond_denom,
          }),
          change: 0,
        },
        {
          title: "Inflation",
          color: "success",
          icon: "mdi-chart-multiple",
          stats: formatter.formatDecimalToPercent(mintStore.inflation),
          change: 0,
        },
        // {
        //   title: "Community Pool",
        //   color: "primary",
        //   icon: "mdi-bank",
        //   stats: formatter.formatTokens(
        //     // @ts-ignore
        //     this.communityPool?.filter(
        //       (x: Coin) => x.denom === staking.params.bond_denom
        //     )
        //   ),
        //   change: 0,
        // },
      ];
    },

  },
  actions: {
    async loadDashboard() {
      this.$reset();
      this.initCoingecko();
      useDistributionStore()
        .fetchCommunityPool()
        .then((x) => {
          this.communityPool = x?.pool
            ?.filter((t) => t.denom.length < 10)
            ?.map((t) => ({
              amount: String(parseInt(t.amount)),
              denom: t.denom,
            }));
        });
      // const gov = useGovStore();
      // gov.fetchProposals('2').then((x) => {
      //   this.proposals = x;
      // });
    },
    initCoingecko() {
      const [firstAsset] = this.blockchain?.assets || [];
      if (firstAsset && firstAsset.coingecko_id) {
        this.coingecko.getCoinInfo(firstAsset.coingecko_id).then((x) => {
          if (x?.market_data) this.coinInfo = x;
        }).catch(() => { /* Market data is optional. */ });
      }
    },
  },
});
