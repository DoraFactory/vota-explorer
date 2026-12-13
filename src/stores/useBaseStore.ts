import { defineStore } from 'pinia';
import { useBlockchain } from '@/stores';
import { decodeTxRaw, type DecodedTxRaw } from '@cosmjs/proto-signing';
import dayjs from 'dayjs';
import type { Block } from '@/types';
import { initialBlocks } from '@/libs/blockFeed';
import { hashTx } from '@/libs';
import { fromBase64 } from '@cosmjs/encoding';

export const useBaseStore = defineStore('baseStore', {
    state: () => {
        return {
            earlest: {} as Block,
            latest: {} as Block,
            recents: [] as Block[],
            theme: (window.localStorage.getItem('theme') || 'dark') as
                | 'light'
                | 'dark',
        };
    },
    getters: {
        blocktime(): number {
            if (this.earlest?.block?.header && this.latest?.block?.header) {
                if (
                    this.latest.block?.header?.height !==
                    this.earlest.block?.header?.height
                ) {
                    const diff = dayjs(this.latest.block?.header?.time).diff(
                        this.earlest.block?.header?.time
                    );
                    const blocks = Number(this.latest.block.header.height) - Number(this.earlest.block.header.height)
                    return diff / (blocks);
                }
            }
            return 6000;
        },
        blockchain() {
            return useBlockchain();
        },
        currentChainId(): string {
            return this.latest?.block?.header?.chain_id || '';
        },
        txsInRecents() {
            const txs = [] as {
                height: string;
                hash: string;
                tx: DecodedTxRaw;
            }[];
            this.recents.forEach((b) =>
                b.block?.data?.txs.forEach((tx: string) => {
                    if (tx) {
                        const raw = fromBase64(tx);
                        try {
                            txs.push({
                                height: b.block.header.height,
                                hash: hashTx(raw),
                                tx: decodeTxRaw(raw),
                            });
                        } catch (e) {
                            console.error(e);
                        }
                    }
                })
            );
            return txs.sort((a, b) => {return Number(b.height) - Number(a.height)});
        },
    },
    actions: {
        async initial() {
            this.fetchLatest(true).catch(() => undefined);
        },
        async clearRecentBlocks() {
            this.recents = [];
        },
        async fetchLatest(initial = false) {
            const client = this.blockchain.rpc;
            const rpc = this.blockchain.current?.endpoints?.rpc?.[0]?.address;
            const home = initial && client && rpc ? await initialBlocks(client.endpoint, rpc) : undefined;
            const latest = home?.tip ?? await client?.getBaseBlockLatest();
            if (client !== this.blockchain.rpc) return this.latest;
            // Initialization can run before the endpoint is ready. Keep the
            // previous valid block instead of replacing it with undefined.
            if (!latest?.block?.header) return this.latest;
            if (latest.block.header.chain_id === this.currentChainId &&
                Number(latest.block.header.height) < Number(this.latest.block.header.height)) return this.latest;
            this.latest = latest;
            if (
                !this.earlest ||
                this.earlest?.block?.header?.chain_id !=
                    this.latest?.block?.header?.chain_id
            ) {
                //reset earlest and recents
                this.earlest = this.latest;
                this.recents = [];
            }
            //check if the block exists in recents
            if (
                this.recents.findIndex(
                    (x) => x?.block_id?.hash === this.latest?.block_id?.hash
                ) === -1
            ) {
                if (this.recents.length >= 50) {
                    this.recents.shift();
                }
                this.recents.push(this.latest);
            }
            return this.latest;
        },

        async fetchValidatorByHeight(height?: number, offset = 0) {
            return this.blockchain.rpc.getBaseValidatorsetAt(
                String(height),
                offset
            );
        },
        async fetchLatestValidators(offset = 0) {
            return this.blockchain.rpc.getBaseValidatorsetLatest(offset);
        },
        async fetchBlock(height?: number | string) {
            return this.blockchain.rpc.getBaseBlockAt(String(height));
        },
        async fetchAbciInfo() {
            return this.blockchain.rpc.getBaseNodeInfo();
        },
        // async fetchNodeInfo() {
        //     return this.blockchain.rpc.no()
        // }
    },
});
