const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
const compiled=ts.transpileModule(fs.readFileSync('src/libs/delegateEndpoint.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const ctx={exports:{}};vm.runInNewContext(compiled,ctx);const resolve=ctx.exports.delegateEndpoint;
const rest='https://vota-testnet-rest.dorafactory.org';
test('only local testnet delegation selects the fixed same-origin transport',()=>{
 assert.equal(resolve('delegate',rest,'doravotatestnet','http://127.0.0.1:5173'),'http://127.0.0.1:5173/pqc-rest');
 for(const args of [['send',rest,'doravotatestnet','http://127.0.0.1:5173'],['delegate',rest,'doravota','http://127.0.0.1:5173'],['delegate',rest,'doravotatestnet','https://example.org'],['delegate','https://custom.example','doravotatestnet','http://127.0.0.1:5173']]) assert.equal(resolve(...args),args[1]);
});
