const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/modules/[chain]/pqcauth/index.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*;\n/gm,'');
const code = ts.transpileModule(source + '\nexports.page={manage,wrongRotationOwner,checkPlugin,connect,pluginState,connectionState,connectionMessage,connectionError};',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture({rotateFor,detect=async()=>true,connect=async()=>({owner:'owner'})}={}) {
  let unmount;const calls=[],wallet={currentAddress:'owner',connectedWallet:{wallet:'Keplr'}};
  const context={exports:{},computed:fn=>({get value(){return fn();}}),ref:value=>({value}),watch(){},onUnmounted:fn=>{unmount=fn;},nextTick:async()=>{},
    useRoute:()=>({query:{rotateFor}}),useI18n:()=>({locale:{value:'en'}}),useWalletStore:()=>wallet,useBlockchain:()=>({chainName:'doravotatestnet'}),useTxDialog:()=>({}),
    pqc:{busy:false,revision:0,receipt:null},getPqc:()=>assert.fail('Unexpected account refresh'),runPqc:()=>assert.fail('No transaction UI for detection or connection'),
    checkPqcSigner:()=>{calls.push('ping');return detect();},connectPqc:(owner,guard,onStage)=>{calls.push(['connect',owner]);return connect(owner,guard,onStage);}};
  vm.runInNewContext(code,context);return {page:context.exports.page,calls,wallet,unmount:()=>unmount()};
}
test('page detects the plugin without an account and exposes success or failure inline',async()=>{
  for(const fail of [false,true]){
    const f=fixture({detect:async()=>{if(fail)throw Error('unavailable');}});f.wallet.currentAddress='';
    await f.page.checkPlugin();assert.equal(f.page.pluginState.value,fail?'error':'ready');assert.deepEqual(f.calls,['ping']);
    assert.equal(f.page.connectionState.value,'idle');
  }
});
test('page explains wallet reading before awaiting connection and reports success inline',async()=>{
  let release;const f=fixture({connect:()=>new Promise(resolve=>{release=resolve;})});
  const pending=f.page.connect();assert.equal(f.page.connectionState.value,'connecting');assert.match(f.page.connectionMessage.value,/Reading the current Keplr account/);
  assert.match(f.page.connectionMessage.value,/No transaction is signed/);
  await f.page.connect();assert.equal(f.calls.length,1);release({owner:'owner'});await pending;
  assert.equal(f.page.connectionState.value,'connected');assert.match(f.page.connectionMessage.value,/Account connected/);
});
test('connection mismatch is inline and never described as a transaction failure',async()=>{
  const f=fixture({connect:async()=>{throw Error('Select the connected software Keplr account before continuing');}});
  await f.page.connect();assert.equal(f.page.connectionState.value,'error');assert.match(f.page.connectionMessage.value,/Reconnect the matching Keplr software account/);
  assert.doesNotMatch(f.page.connectionMessage.value,/hash|transaction failed/i);
});
test('unmounted page ignores late detection and account connection results',async()=>{
  let detect,connect;const f=fixture({detect:()=>new Promise(r=>{detect=r;}),connect:()=>new Promise(r=>{connect=r;})});
  const a=f.page.checkPlugin(),b=f.page.connect();f.unmount();detect(true);connect({owner:'owner'});await Promise.all([a,b]);
  assert.notEqual(f.page.pluginState.value,'ready');assert.notEqual(f.page.connectionState.value,'connected');
});

test('rotation link never starts a transaction for a different selected wallet',async()=>{
  const f=fixture({rotateFor:'another-owner'});
  assert.equal(f.page.wrongRotationOwner.value,true);
  await f.page.manage('rotate');
  assert.deepEqual(f.calls,[]);
  f.wallet.currentAddress='another-owner';
  assert.equal(f.page.wrongRotationOwner.value,false);
});

test('connect feedback follows the real approval stage and distinguishes cancellation from expiry',async()=>{
  for (const [stage, reason, expected] of [
    ['keplr', 'Request rejected', /No request was sent to PQC Signer/],
    ['signer', 'Signer window closed', /cancelled in PQC Signer/],
    ['signer', 'Signer request expired', /timed out/],
    ['signer', 'Request closed or expired', /No connection result/],
  ]) {
    const f=fixture({connect:async (_owner,guard,onStage)=>{
      guard(); onStage(stage);
      if(stage==='signer') assert.match(f.page.connectionMessage.value,/Confirm the connection in PQC Signer/);
      throw Error(reason);
    }});
    await f.page.connect();
    assert.match(f.page.connectionMessage.value,expected);
  }
});
