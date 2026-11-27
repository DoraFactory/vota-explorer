const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('src/pqc/index.ts','utf8').replace(/^import .*;\n/gm,'').replace("import('./generated/explorer.js')",'loadSdk()');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture(fail=false){
  const states=[], settled=[], calls=[];
  const ctx={exports:{},setTimeout,clearTimeout,reactive:x=>x,watch(){},i18n:{global:{locale:{value:'cn'}}},
    signerErrorText:message=>message,steps:{checking:['Checking','Account','检查','账户'],pqc:['PQC','Approve','签名','确认'],error:['Error','Stopped','失败','停止'],done:['Done','Confirmed','完成','确认']},
    window:{fetch(){},addEventListener(){}},useBlockchain:()=>({chainName:'doravotatestnet'}),useWalletStore:()=>({currentAddress:'owner',connectedWallet:{wallet:'Keplr'}}),
    loadSdk:async()=>({SignerChain:class{},ExplorerCoordinator:class{
      constructor(options){this.options=options;this.signer={request:async method=>{calls.push(method);if(fail)throw Error('Plugin unavailable');return {version:1};}};}
      async connect(owner){calls.push(['connect',owner]);this.options.progress('connect');states.push(ctx.exports.pqc.visible);if(fail)throw Error('Select the connected software Keplr account before continuing');return {owner};}
      async execute(){this.options.progress('pqc');states.push(ctx.exports.pqc.visible);if(fail)throw Error('User rejected');return {tx_response:{height:'10',code:0}};}
      async settle(owner,hash){settled.push([owner,hash]);}
    }})};
  vm.runInNewContext(code,ctx);ctx.exports.installPqc();
  return {ctx,api:ctx.exports,host:ctx.window.doraPqcTransactions,states,settled,calls};
}
test('widget transactions keep all progress and results in the existing dialog',async()=>{
  const f=fixture(),updates=[];
  const result=await f.host.execute({transaction:{chainId:'vota-testnet'},onProgress:s=>{updates.push(s);assert.equal(f.api.pqc.visible,false);}},()=>{throw Error('unexpected classic')});
  assert.deepEqual(updates.map(s=>s.title),['检查','签名']);
  assert.deepEqual(f.states,[false]);assert.equal(result.tx_response.height,'10');
  assert.equal(f.api.pqc.visible,false);assert.equal(f.api.pqc.busy,false);
  await f.host.settled({owner:'owner',chainId:'vota-testnet',txhash:'HASH'});
  assert.deepEqual(f.settled,[['owner','HASH']]);assert.equal(f.api.pqc.visible,false);
  await f.api.runPqc(async()=>true);assert.equal(f.api.pqc.visible,true);
});
test('rejection returns to the widget without opening a second error dialog',async()=>{
  const f=fixture(true),updates=[];
  await assert.rejects(f.host.execute({transaction:{chainId:'vota-testnet'},onProgress:s=>updates.push(s)},()=>{}),/User rejected/);
  assert.equal(updates.at(-1).title,'失败');assert.equal(f.api.pqc.visible,false);assert.equal(f.api.pqc.busy,false);
  assert.equal(await f.host.execute({transaction:{chainId:'other'}},async()=>42),42);
});
test('old signer guidance is localized inside the widget error surface',async()=>{
  const f=fixture(true),updates=[];
  const client=await f.api.getPqc();
  client.execute=async()=>{const e=Error('Reload Dora PQC Signer');e.code='SIGNER_UPDATE_REQUIRED';throw e;};
  await assert.rejects(f.host.execute({transaction:{chainId:'vota-testnet'},onProgress:s=>updates.push(s)},()=>{}),/重新加载 Dora PQC Signer/);
  assert.equal(f.api.pqc.visible,false);assert.equal(f.api.pqc.busy,false);
});
test('Explorer forwards the dialog cancellation and local-hash callbacks to the coordinator',async()=>{
  const f=fixture();let checked=0,hash;
  const assertActive=()=>{checked++;};const onBroadcast=value=>{hash=value;};
  const client=await f.api.getPqc();
  client.execute=async context=>{
    assert.equal(context.assertActive,assertActive);assert.equal(context.onBroadcast,onBroadcast);
    context.assertActive();context.onBroadcast('A'.repeat(64));return {tx_response:{txhash:hash,code:0}};
  };
  await f.host.execute({transaction:{chainId:'vota-testnet'},assertActive,onBroadcast,onProgress(){}},()=>assert.fail('fallback'));
  assert.equal(checked,1);assert.equal(hash,'A'.repeat(64));assert.equal(f.api.pqc.visible,false);
});

test('extension detection only pings and preserves transaction state on success and failure',async()=>{
  for(const fail of [false,true]){
    const f=fixture(fail),receipt={txhash:'saved-hash'};
    Object.assign(f.api.pqc,{receipt,step:'pending',error:'previous',busy:true,visible:false});
    if(fail)await assert.rejects(f.api.checkPqcSigner(),/Plugin unavailable/);else await f.api.checkPqcSigner();
    assert.deepEqual(f.calls,['ping']);assert.equal(f.api.pqc.receipt,receipt);
    assert.equal(f.api.pqc.step,'pending');assert.equal(f.api.pqc.error,'previous');assert.equal(f.api.pqc.visible,false);assert.equal(f.api.pqc.busy,true);
  }
});
test('extension response timeout starts after the Explorer SDK has loaded',async()=>{
  const f=fixture();
  const loadSdk=f.ctx.loadSdk;
  let finishLoad,timers=0;
  f.ctx.loadSdk=()=>new Promise(resolve=>{finishLoad=()=>resolve(loadSdk());});
  f.ctx.setTimeout=(callback,ms)=>{timers++;return setTimeout(callback,ms);};
  const detection=f.api.checkPqcSigner();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(timers,0);
  finishLoad();
  await detection;
  assert.equal(timers,1);
  assert.deepEqual(f.calls,['ping']);
});
test('account connection success and rejection never open transaction progress or erase a receipt',async()=>{
  for(const fail of [false,true]){
    const f=fixture(fail),receipt={txhash:'saved-hash'};f.api.pqc.receipt=receipt;
    if(fail)await assert.rejects(f.api.connectPqc('owner'),/Select the connected software/);
    else assert.equal((await f.api.connectPqc('owner')).owner,'owner');
    assert.deepEqual(f.calls,[['connect','owner']]);assert.deepEqual(f.states,[false]);
    assert.equal(f.api.pqc.visible,false);assert.equal(f.api.pqc.error,'');assert.equal(f.api.pqc.receipt,receipt);assert.equal(f.api.pqc.busy,false);
    await f.api.runPqc(async()=>true);assert.equal(f.api.pqc.visible,true);
  }
});
test('connection is serialized and account changes during module loading block wallet access',async()=>{
  const f=fixture();f.api.pqc.busy=true;
  await assert.rejects(f.api.connectPqc('owner'),/in progress/);assert.equal(f.calls.length,0);
  f.api.pqc.busy=false;
  const pending=f.api.connectPqc('owner');f.api.pqc.revision++;
  await assert.rejects(pending,/Account or network changed/);assert.equal(f.calls.length,0);assert.equal(f.api.pqc.busy,false);
  await assert.rejects(f.api.connectPqc('owner',()=>{throw Error('page closed');}),/page closed/);assert.equal(f.calls.length,0);
});
test('late account connection results are rejected without transaction error UI',async()=>{
  const f=fixture(),client=await f.api.getPqc();let release;
  client.connect=()=>new Promise(resolve=>{release=resolve;});
  const pending=f.api.connectPqc('owner');await new Promise(resolve=>setImmediate(resolve));
  f.api.pqc.revision++;release({owner:'owner'});
  await assert.rejects(pending,/Account or network changed/);assert.equal(f.api.pqc.visible,false);assert.equal(f.api.pqc.busy,false);
});
