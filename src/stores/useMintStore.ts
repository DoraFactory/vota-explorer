import { defineStore } from 'pinia';
import { useBlockchain } from './useBlockchain';

export const useMintStore = defineStore('mintStore', {
  state: () => {
    return {
      inflation: '0',
      loaded: false,
    };
  },
  getters: {
    blockchain() {
      return useBlockchain();
    },
  },
  actions: {
    initial() {
      this.loaded = false;
      this.inflation = '0';
      this.fetchInflation();
    },
    async fetchInflation() {
      const rpc = this.blockchain.rpc;
      const res = await rpc?.getMintInflation().catch(() => undefined);
      if (rpc === this.blockchain.rpc && res?.inflation != null) {
        this.inflation = res.inflation;
        this.loaded = true;
      }
    },
  },
});
