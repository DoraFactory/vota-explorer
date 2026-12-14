import { defineStore } from 'pinia';
import { useBlockchain } from './useBlockchain';
import type { NodeInfo } from '@/types';

type ModuleKey = 'staking' | 'gov' | 'distribution' | 'slashing';
type Fields = Record<string, unknown>;

// Keep the API values intact for presentation in the active locale.
export const useParamStore = defineStore('paramstore', {
  state: () => ({
    revision: 0,
    groups: {} as Partial<Record<ModuleKey, Fields>>,
    node: undefined as NodeInfo | undefined,
    errors: {} as Partial<Record<ModuleKey | 'node', boolean>>,
  }),
  actions: {
    initial() {
      const network = useBlockchain();
      const client = network.rpc;
      const request = ++this.revision;
      const current = () => client === network.rpc && request === this.revision;
      this.groups = {};
      this.errors = {};
      this.node = undefined;
      const load = async (key: ModuleKey, read: () => Promise<object>) => {
        try {
          const values = await read();
          if (!values) throw Error('Missing parameters');
          if (current()) this.groups[key] = { ...values };
        } catch {
          if (current()) this.errors[key] = true;
        }
      };
      void load('staking', async () => (await client.getStakingParams()).params);
      void load('distribution', async () => (await client.getDistributionParams()).params);
      void load('slashing', async () => (await client.getSlashingParams()).params);
      if (!network.current?.excludes?.includes('governance')) {
        void load('gov', async () => {
          const voting = await client.getGovParamsVoting();
          if (voting.params) return voting.params;
          const [deposit, tally] = await Promise.all([client.getGovParamsDeposit(), client.getGovParamsTally()]);
          return { ...voting.voting_params, ...deposit.deposit_params, ...tally.tally_params };
        });
      }
      client.getBaseNodeInfo().then(node => {
        if (current()) this.node = node;
      }).catch(() => {
        if (current()) this.errors.node = true;
      });
    },
  },
});
