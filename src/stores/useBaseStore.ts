import { defineStore } from 'pinia';
import { useBlockchain } from '@/stores';
import { decodeTxRaw, type DecodedTxRaw } from '@cosmjs/proto-signing';
import dayjs from 'dayjs';
import type { Block } from '@/types';
import { hashTx } from '@/libs';
import { fromBase64 } from '@cosmjs/encoding';

export const useBaseStore = defineStore('baseStore', {
    state: () => {
        return {
            earlest: {} as Block,
            latest: {} as Block,
            recents: [] as Block[],
            previewHeight: 0,
            blockStatus: 'loading' as 'loading' | 'live' | 'delayed' | 'unavailable',
            blockRequest: 0,
            theme: (window.localStorage.getItem('theme') || 'dark') as
                | 'light'
                | 'dark',
        };
    },
    getters: {
        feedStatus(): 'live' | 'preview' | 'delayed' | 'unavailable' | 'loading' {
            if (this.blockStatus === 'unavailable') return 'unavailable';
            if (this.previewHeight > Number(this.latest?.block?.header.height ?? 0)) return 'preview';
            return this.blockStatus;
        },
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
            this.fetchLatest().catch(() => undefined);
        },
        resetBlockFeed() {
            this.blockRequest++;
            this.latest = {} as Block;
            this.earlest = {} as Block;
            this.recents = [];
            this.previewHeight = 0;
            this.blockStatus = 'loading';
        },
        async fetchLatest() {
            const client = this.blockchain.rpc;
            if (!client) return this.latest;
            const request = ++this.blockRequest;
            const current = () => client === this.blockchain.rpc && request === this.blockRequest;
            let latest: Block;
            try {
                latest = await client.getBaseBlockLatest();
                if (!current()) return this.latest;
                const header = latest?.block?.header;
                const expected = this.blockchain.chainName === 'doravotatestnet' ? 'vota-testnet'
                    : this.blockchain.chainName === 'doravota' ? 'vota-ash' : this.blockchain.current?.chainId;
                if (!header?.chain_id || (expected && header.chain_id !== expected) ||
                    !latest.block_id?.hash || !/^[1-9]\d*$/.test(header.height) ||
                    !Number.isSafeInteger(Number(header.height)) || !Number.isFinite(Date.parse(header.time)))
                    throw Error('Invalid latest block or unexpected network');
                const previous = this.latest?.block?.header;
                if (previous && header.chain_id === previous.chain_id) {
                    if (Number(header.height) < Number(previous.height)) {
                        this.blockStatus = 'delayed';
                        return this.latest;
                    }
                    if (header.height === previous.height && latest.block_id.hash !== this.latest.block_id.hash)
                        throw Error('Inconsistent block at the current height');
                }
                const age = Date.now() - Date.parse(header.time);
                this.blockStatus = age < -5000 || age > 30000 ? 'delayed' : 'live';
            } catch (error) {
                if (!current()) return this.latest;
                this.blockStatus = 'unavailable';
                throw error;
            }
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
