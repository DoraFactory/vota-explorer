import { reactive, watch } from 'vue';
import i18n from '@/plugins/i18n';
import { steps, signerErrorText } from './messages';
import { useWalletStore } from '@/stores/useWalletStore';
import { useBlockchain } from '@/stores/useBlockchain';

export const pqc = reactive({ visible: false, busy: false, step: '', error: '', receipt: null as any, revision: 0 });
let client: any;
let loading: Promise<any> | undefined;
let connecting = false;
let widgetProgress: ((status: {title: string; description: string}) => void) | undefined;
export function setStep(step: string) {
  // Account connection is not a transaction. Its caller owns inline feedback.
  if (connecting) return;
  pqc.step = step;
  if (widgetProgress) {
    pqc.visible = false;
    const pair = steps[step] || steps.checking;
    const offset = ['cn','zh','zh-CN'].includes(String(i18n.global.locale.value)) ? 2 : 0;
    widgetProgress({ title: pair[offset], description: pair[offset + 1] });
  } else pqc.visible = true;
}
export async function getPqc() {
  if (client) return client;
  if (!loading) loading = (async () => {
    // Bundled from the reviewed local SDK; no CDN or remote executable code.
    const sdk = await import('./generated/explorer.js');
    client = new sdk.ExplorerCoordinator({
      chain: new sdk.SignerChain(window.fetch.bind(window), "/pqc-rest", "/pqc-rpc"),
      capture(owner: string) {
        const revision = pqc.revision;
        const check = () => {
          if (revision !== pqc.revision || useBlockchain().chainName !== 'doravotatestnet' || useWalletStore().currentAddress !== owner)
            throw Error('Account or network changed. Start again.');
        };
        check(); return check;
      },
      progress: setStep,
      receipt(value: any) { pqc.receipt = value; },
    });
    return client;
  })().catch(e => { loading = undefined; throw e; });
  return loading;
}
export async function checkPqcSigner() {
  const client = await getPqc();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      client.checkSigner(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('PQC Signer detection timed out. Try again.')), 8000); }),
    ]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}
export type ConnectionStage = 'keplr' | 'detect' | 'signer';
export async function connectPqc(owner: string, assertActive: () => void = () => {}, onStage?: (stage: ConnectionStage) => void) {
  if (pqc.busy) throw Error('Another operation is in progress');
  const revision = pqc.revision;
  const guard = () => {
    assertActive();
    if (revision !== pqc.revision || useBlockchain().chainName !== 'doravotatestnet' || useWalletStore().currentAddress !== owner)
      throw Error('Account or network changed. Start again.');
    if (useWalletStore().connectedWallet?.wallet !== 'Keplr') throw Error('Connect Keplr before using the PQC signer.');
  };
  guard(); connecting = true; pqc.busy = true;
  try {
    const client = await getPqc(); guard();
    const account = await client.connect(owner, (stage: ConnectionStage) => {
      guard();
      onStage?.(stage);
    }); guard();
    return account;
  } finally { connecting = false; pqc.busy = false; }
}
export async function runPqc<T>(action: (client: any) => Promise<T>): Promise<T | undefined> {
  if (pqc.busy) return;
  pqc.busy = true; pqc.error = ''; pqc.receipt = null; setStep('checking');
  try { const result = await action(await getPqc()); if (!pqc.receipt) setStep('done'); return result; }
  catch (e: any) {
    const zh = ['cn','zh','zh-CN'].includes(String(i18n.global.locale.value));
    pqc.error = e.code === 'SIGNER_UPDATE_REQUIRED' && zh
      ? '当前插件不支持此操作。请先更新 PQC Signer 并刷新页面。尚未签名或发送交易。'
      : e.message || String(e);
    setStep('error');
  }
  finally { pqc.busy = false; }
}
export function installPqc() {
  watch(() => [useWalletStore().currentAddress, useWalletStore().connectedWallet?.wallet, useBlockchain().chainName], () => { pqc.revision++; pqc.receipt = null; }, { flush: 'sync' });
  window.addEventListener('keplr_keystorechange', () => { pqc.revision++; pqc.receipt = null; });
  // Installed before mounting any transaction button. It also covers token conversion.
  (window as any).doraPqcTransactions = {
    language: () => /^(cn|zh)/i.test(String(i18n.global.locale.value)) ? 'zh' : 'en',
    async feeMode(owner: string) { return (await getPqc()).feeMode(owner); },
    async execute(context: any, classic: any) {
      if (context.transaction.chainId !== 'vota-testnet') return classic();
      if (pqc.busy) throw Error('Another operation is in progress');
      widgetProgress = typeof context.onProgress === 'function' ? context.onProgress : undefined;
      pqc.busy = true; pqc.error = ''; pqc.receipt = null; setStep('checking');
      try { return await (await getPqc()).execute(context, classic); }
      catch (e: any) {
        const zh = ['cn','zh','zh-CN'].includes(String(i18n.global.locale.value));
        if (zh && e instanceof Error) e.message = signerErrorText(e.message, true);
        if (e.code === 'SIGNER_UPDATE_REQUIRED' && zh) e.message = '当前运行的 PQC 插件尚不支持这类交易。请在 Chrome 扩展程序中重新加载 Dora PQC Signer，再刷新此页面。尚未签名或发送交易。';
        if (zh && e.message === 'Protection is active. Reopen the form to review the signer fee.') e.message = '账户已启用 PQC 保护。请重新打开交易表单，在签名器中核对手续费。';
        pqc.error = e.message || String(e); setStep('error'); throw e;
      }
      finally { if (widgetProgress) pqc.visible = false; widgetProgress = undefined; pqc.busy = false; }
    },
    async settled({owner, chainId, txhash}: {owner: string; chainId: string; txhash: string}) {
      if (chainId !== 'vota-testnet') return;
      await (await getPqc()).settle(owner, txhash);
    },
  };
}
