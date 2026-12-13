const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('src/pqc/walletIdentity.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const context={exports:{}};vm.runInNewContext(code,context);
const check=context.exports.assertSelectedKeplrAccount;
test('protection state is shown only for the account actually selected in Keplr',async()=>{
 let requested;
 await check({getKey:async chain=>{requested=chain;return {bech32Address:'owner'};}},'owner');
 assert.equal(requested,'vota-testnet');
 await assert.rejects(check({getKey:async()=>({bech32Address:'other'})},'owner'),/differs from this page/);
 await assert.rejects(check(undefined,'owner'),/unavailable/);
 await assert.rejects(check({getKey:async()=>{throw Error('locked');}},'owner'),/locked/);
});
test('PQC page clears old state before identity lookup and retains the stale-response guard',()=>{
 const source=fs.readFileSync('src/modules/[chain]/pqcauth/index.vue','utf8');
 assert.ok(source.indexOf('snapshot.value = null') < source.indexOf('await assertSelectedKeplrAccount'));
 assert.ok(source.indexOf('await assertSelectedKeplrAccount') < source.indexOf('await client.refresh(owner)'));
 assert.match(source,/if \(v !== version\) return;/);
 assert.match(source,/wallet.currentAddress && snapshot && !pendingChange && !pending/);
});
