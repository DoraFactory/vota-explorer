import { defineStore } from 'pinia';
import { useBlockchain } from './useBlockchain';
import { fromBech32, toBech32 } from '@cosmjs/encoding';
import type {
  Delegation,
  Coin,
  UnbondingResponses,
  DelegatorRewards,
  WalletConnected,
} from '@/types';
import { useStakingStore } from './useStakingStore';
import router from '@/router'

let assetRevision = 0;

export const useWalletStore = defineStore('walletStore', {
  state: () => {
    return {
      balances: [] as Coin[],
      assetState: 'loading' as 'loading' | 'ready' | 'error',
      balanceOwner: '',
      balanceEndpoint: '',
      delegations: [] as Delegation[],
      unbonding: [] as UnbondingResponses[],
      rewards: {total: [], rewards: []} as DelegatorRewards,
      wallet: {} as WalletConnected
    };
  },
  getters: {
    blockchain() {
      return useBlockchain();
    },
    connectedWallet() {
      // @ts-ignore
      if(this.wallet.cosmosAddress) return this.wallet
      const chainStore = useBlockchain();
      const key = chainStore.defaultHDPath;
      const connected = JSON.parse(localStorage.getItem(key) || '{}');
      return connected
    },
    balanceOfStakingToken(): Coin {
      const stakingStore = useStakingStore();
      return (
        this.balances.find(
          (x) => x.denom === stakingStore.params.bond_denom
        ) || { amount: '0', denom: stakingStore.params.bond_denom }
      );
    },
    stakingAmount(): Coin {
      const stakingStore = useStakingStore();
      const denom = stakingStore.params.bond_denom || this.delegations[0]?.balance.denom;
      const amount = this.delegations.reduce((sum, row) =>
        row.balance.denom === denom ? sum + BigInt(row.balance.amount) : sum, BigInt(0));
      return { amount: amount.toString(), denom };
    },
    rewardAmount() {
      const stakingStore = useStakingStore();
      // @ts-ignore
      const reward = this.rewards.total?.find(
        (x: Coin) => x.denom === stakingStore.params.bond_denom
      );
      return reward || { amount: '0', denom: stakingStore.params.bond_denom };
    },
    unbondingAmount(): Coin {
      const amount = this.unbonding.reduce((sum, row) =>
        row.entries.reduce((total, entry) => total + BigInt(entry.balance), sum), BigInt(0));
      return { amount: amount.toString(), denom: useStakingStore().params.bond_denom };
    },
    currentAddress() {
      if (!this.connectedWallet?.cosmosAddress) return '';
      const { prefix, data } = fromBech32(this.connectedWallet.cosmosAddress, 1023);
      const chainStore = useBlockchain();
      return toBech32(chainStore.current?.bech32Prefix || prefix, data);
    },
    shortAddress() {
      const address: string = this.currentAddress
      if(address.length > 4) {
        return `${address.substring(address.length -4)}`
      }
      return ""
    }
  },
  actions: {

    async loadMyAsset() {
      const revision = ++assetRevision;
      const owner = this.currentAddress;
      const endpoint = this.blockchain.endpoint?.address;
      this.assetState = 'loading';
      if (!owner || this.balanceOwner !== owner || this.balanceEndpoint !== endpoint) {
        this.balances = [];
        this.balanceOwner = '';
        this.balanceEndpoint = '';
        this.delegations = [];
        this.unbonding = [];
        this.rewards = { total: [], rewards: [] };
      }
      if (!owner || !endpoint) return;
      const client = this.blockchain.rpc;
      const current = () => assetRevision === revision && this.currentAddress === owner && this.blockchain.endpoint?.address === endpoint;
      try {
        const [bank, staking, unbond, distribution] = await Promise.all([
          client.getBankBalances(owner), client.getStakingDelegations(owner),
          client.getStakingDelegatorUnbonding(owner), client.getDistributionDelegatorRewards(owner),
        ]);
        if (!current()) return;
        this.balances = bank.balances;
        this.delegations = staking.delegation_responses;
        this.unbonding = unbond.unbonding_responses;
        this.rewards = distribution;
        this.balanceOwner = owner;
        this.balanceEndpoint = endpoint;
        this.assetState = 'ready';
      } catch {
        if (current()) this.assetState = 'error';
      }
    },
    myBalance() {
      return this.blockchain.rpc.getBankBalances(this.currentAddress);
    },
    myDelegations() {
      return this.blockchain.rpc.getStakingDelegations(this.currentAddress);
    },
    myUnbonding() {
      return this.blockchain.rpc.getStakingDelegatorUnbonding(
        this.currentAddress
      );
    },
    disconnect() {
      assetRevision++;
      const chainStore = useBlockchain();
      const key = chainStore.defaultHDPath;
      localStorage.removeItem(key);
      this.$reset()
    },
    setConnectedWallet(value: WalletConnected) {
      if(value) this.wallet = value 
    },
    suggestChain() {
      // const router = useRouter()
      router.push({path: '/wallet/keplr'})
    }
  },
});