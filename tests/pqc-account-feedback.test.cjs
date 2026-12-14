const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/modules/[chain]/pqcauth/index.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*;\n/gm,'');
const code = ts.transpileModule(source + '\nexports.page={status,loading,refresh,waitingWindow,unresolved,checkArchived,historyResult,snapshot,pending,recovering,blocksLeft,canCancel,manage,wrongRotationOwner,startProtection,connect,connectionState,connectionMessage,connectionError};',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture({rotateFor,connect=async()=>({owner:'owner'})}={}) {
  let unmount,watchSnapshot,timer;const calls=[],wallet={currentAddress:'owner',connectedWallet:{wallet:'Keplr'}};
  const context={exports:{},computed:fn=>({get value(){return fn();}}),ref:value=>({value}),watch(source,cb){if(typeof source!=='function')watchSnapshot=cb;},document:{hidden:false},setTimeout(fn){timer=fn;},clearTimeout(){timer=null;},onUnmounted:fn=>{unmount=fn;},nextTick:async()=>{},
    useRoute:()=>({query:{rotateFor}}),useI18n:()=>({locale:{value:'en'}}),useWalletStore:()=>wallet,useBlockchain:()=>({chainName:'doravotatestnet'}),useTxDialog:()=>({}),
    pqc:{busy:false,revision:0,receipt:null},getPqc:()=>assert.fail('Unexpected account refresh'),runPqc:()=>assert.fail('No transaction UI for detection or connection'),
    signerErrorText:message=>message,connectPqc:(owner,guard,onStage)=>{calls.push(['connect',owner]);return connect(owner,guard,onStage);}};
  vm.runInNewContext(code,context);return {page:context.exports.page,calls,wallet,context,watchSnapshot,poll:()=>timer(),unmount:()=>unmount()};
}
test('the first click only connects, a separate click registers or re-enables', async () => {
  for (const kind of ['register', 'enable']) {
    const {page,context,calls} = fixture();
    page.snapshot.value = {params:{}, policy: kind === 'enable' ? {policy:{self_enforced:false}} : null};
    await page.startProtection();
    assert.deepEqual(calls, [['connect','owner']]);
    assert.equal(page.connectionState.value,'connected');
    context.runPqc = fn => fn({manage: action => {calls.push(action); context.pqc.revision++;}});
    await page.startProtection();
    assert.equal(calls[1], kind);
  }
});
test('failed connection leaves the same action available for retry, pending blocks it', async () => {
  const {page,calls} = fixture({connect:async()=>{throw Error('PQC Signer is unavailable');}});
  page.snapshot.value = {params:{}};
  await page.startProtection();
  assert.match(page.connectionMessage.value,/not detected/);
  await page.startProtection();
  page.pending.value = {txhash:'A'.repeat(64)};
  await page.startProtection();
  assert.equal(calls.length,2);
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
test('unmounted page ignores late account connection results',async()=>{
  let resolve;
  const f=fixture({connect:()=>new Promise(r=>{resolve=r;})});
  const pending=f.page.connect();
  f.unmount();
  resolve({owner:'owner'});
  await pending;
  assert.notEqual(f.page.connectionState.value,'connected');
});
test('rotation link never starts a transaction for a different selected wallet',async()=>{
  const f=fixture({rotateFor:'another-owner'});
  assert.equal(f.page.wrongRotationOwner.value,true);
  await f.page.manage('rotate');
  assert.deepEqual(f.calls,[]);
  f.wallet.currentAddress='another-owner';
  assert.equal(f.page.wrongRotationOwner.value,false);
});

function recovery(height='9007199254740993'){
  return {height,policy:{
    active_signing_key:{key_id:'1',inactive_from_height:'9007199254740996'},
    policy:{owner:'owner',pending_change_kind:'POLICY_CHANGE_KIND_RECOVER_SIGNING',
      pending_effective_height:'9007199254740996',pending_signing_key_id:'3',
      policy_version:'1',pending_policy_version:'2'}
  }};
}
test('only active recovery can be cancelled, strictly before activation, without a pending broadcast',async()=>{
  const {page,context}=fixture();
  const state=recovery();
  page.snapshot.value=state;
  assert.equal(page.blocksLeft.value,2n);
  assert.equal(page.canCancel.value,true);
  await page.manage('rotate');
  for(const height of ['9007199254740995','9007199254740996','invalid',9007199254740993]){
    page.snapshot.value=recovery(height);
    assert.equal(page.canCancel.value,false);
    await page.manage('cancelRecovery');
  }
  for(const patch of [{owner:'other'},{pending_change_kind:'POLICY_CHANGE_KIND_ROTATE_SIGNING'},
    {pending_signing_key_id:'1'},{pending_policy_version:'3'},{pending_effective_height:'9007199254740998'}]){
    page.snapshot.value=recovery();
    Object.assign(page.snapshot.value.policy.policy,patch);
    assert.equal(page.canCancel.value,false);
    await page.manage('cancelRecovery');
  }
  page.snapshot.value=recovery('9007199254740994');
  page.pending.value={txhash:'unresolved'};
  await page.manage('cancelRecovery');
  page.pending.value=null;
  assert.equal(page.blocksLeft.value,1n);
  const calls=[];
  context.runPqc=fn=>fn({manage:(...args)=>calls.push(args)});
  context.assertSelectedKeplrAccount=async()=>{};
  context.window={};
  context.getPqc=async()=>({pending:()=>null,unresolved:()=>[],refresh:async()=>state});
  await page.manage('cancelRecovery');
  assert.deepEqual(calls.map(c=>c.slice(0,2)),[['cancelRecovery','owner']]);
  assert.doesNotThrow(calls[0][2]);
  context.pqc.revision++;
  assert.throws(calls[0][2], /Account changed/);
});
test('recovery polling expires the cancel action and ignores replies after leaving the page',async()=>{
  const f=fixture(),{page,context}=f;
  page.snapshot.value=recovery();
  context.getPqc=async()=>({pending:()=>null,unresolved:()=>[],refresh:async()=>recovery('9007199254740995')});
  f.watchSnapshot(page.snapshot.value,null,()=>{});
  await f.poll();
  assert.equal(page.blocksLeft.value,0n);
  assert.equal(page.canCancel.value,false);
  page.snapshot.value=recovery();
  f.watchSnapshot(page.snapshot.value,null,()=>{});
  const result=f.poll();
  f.unmount();
  await result;
  assert.equal(page.blocksLeft.value,2n);
});
test('an expired transaction permits only cancellation after the SDK checks its specific hash',async()=>{
  const f=fixture(),{page,context}=f;
  page.snapshot.value=recovery();
  const prior={txhash:'A'.repeat(64)};
  context.getPqc=async()=>({pending:()=>prior,unresolved:()=>[],canCancelPastPending:()=>true,refresh:async()=>recovery()});
  f.watchSnapshot(page.snapshot.value,null,()=>{});
  await f.poll();
  assert.equal(page.canCancel.value,true);
  await page.manage('rotate');
  page.pending.value={txhash:'B'.repeat(64)};
  assert.equal(page.canCancel.value,false);
  page.pending.value=prior;
  context.runPqc=fn=>fn({manage:(_kind,_owner,guard)=>{guard();f.unmount();assert.throws(guard,/page closed/);}});
  await page.manage('cancelRecovery');
});

test('older protocol-compatible builds get a specific upgrade prompt',async()=>{
  const {page}=fixture({connect:async()=>{throw Object.assign(Error(),{code:'SIGNER_UPDATE_REQUIRED'});}});
  await page.connect();
  assert.match(page.connectionMessage.value,/Update PQC Signer/);
});
test('checking an archived receipt preserves the current transaction and respects account changes',async()=>{
  const {page,context,wallet}=fixture(),hash='A'.repeat(64);
  page.pending.value={txhash:'B'.repeat(64)};
  page.unresolved.value=[{txhash:hash}];
  let change=false;
  context.getPqc=async()=>({unresolved:()=>[],settleArchived:async(owner,h,guard)=>{
    assert.equal(owner,'owner');assert.equal(h,hash);if(change)wallet.currentAddress='other';
    guard();return {txhash:hash,state:'confirmed'};
  }});
  await page.checkArchived(hash);
  assert.match(page.historyResult.value,/Confirmed/);
  assert.equal(page.pending.value.txhash,'B'.repeat(64));
  assert.equal(page.unresolved.value.length,0);
  change=true;await page.checkArchived(hash);
  assert.equal(page.historyResult.value,'');
});

test('new-account upgrade guidance is shown without a transaction approval',async()=>{
  const {page,calls}=fixture({connect:async()=>{throw Object.assign(Error('plugin'),{code:'SIGNER_UPDATE_REQUIRED'});}});
  await page.connect();
  assert.equal(page.connectionState.value,'error');
  assert.match(page.connectionMessage.value,/Update PQC Signer and reload/);
  assert.equal(calls.length,1);
});

test('a short window warning cannot itself permit a cancellation and clears on a new snapshot',async()=>{
  const f=fixture(),{page,context}=f;
  const prior={txhash:'A'.repeat(64)},timing={reviewHeight:'9007199254740995',lastInclusionHeight:'9007199254740995',overlap:false};
  page.snapshot.value=recovery();
  context.getPqc=async()=>({pending:()=>prior,unresolved:()=>[],canCancelPastPending:()=>false,cancellationWindow:()=>timing,refresh:async()=>recovery()});
  f.watchSnapshot(page.snapshot.value,null,()=>{});await f.poll();
  assert.equal(page.waitingWindow.value,timing);
  assert.equal(page.canCancel.value,false);
  await page.manage('cancelRecovery');
  context.getPqc=async()=>({pending:()=>null,unresolved:()=>[],refresh:async()=>recovery()});
  f.watchSnapshot(page.snapshot.value,null,()=>{});await f.poll();
  assert.equal(page.waitingWindow.value,null);
  assert.equal(page.canCancel.value,true);
});

test('missing archived receipt differs from an unavailable service and both preserve the hash',async()=>{
  const {page,context}=fixture(),hash='B'.repeat(64);
  const items=[{txhash:hash}];page.unresolved.value=items;
  for(const offline of [false,true]){
    context.getPqc=async()=>({unresolved:()=>items,settleArchived:async()=>{if(offline)throw Error('offline');return null;}});
    await page.checkArchived(hash);
    assert.match(page.historyResult.value,offline?/Could not verify/:/No receipt yet/);
    assert.equal(page.unresolved.value[0].txhash,hash);
  }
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

test('protection badge follows the current snapshot even when the previous wallet replies late', async () => {
  const { page, context, wallet } = fixture();
  let release;
  context.window = {};
  context.assertSelectedKeplrAccount = async () => {};
  const old = new Promise(resolve => { release = resolve; });
  const state = enabled => ({ params: {}, policy: { policy: { self_enforced: enabled } } });
  context.getPqc = async () => ({
    pending: () => null, unresolved: () => [],
    refresh: owner => owner === 'owner' ? old : state(false),
  });
  const initial = page.refresh();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(page.status.value, 'loading');
  wallet.currentAddress = 'another';
  await page.refresh();
  assert.equal(page.status.value, 'off');
  release(state(true));
  await initial;
  assert.equal(page.status.value, 'off');
  page.snapshot.value = state(true);
  assert.equal(page.status.value, 'active');
  page.snapshot.value = recovery();
  assert.equal(page.status.value, 'pending');
  page.snapshot.value = null;
  assert.equal(page.status.value, 'unknown');
});
