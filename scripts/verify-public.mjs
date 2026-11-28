import assert from 'node:assert/strict';
import vm from 'node:vm';
const base = 'https://jeremiaharting.github.io';
for (const path of ['/', '/fiery/', '/artworks.json', '/redirect.js', '/style.css']) {
  const r = await fetch(base + path, {cache:'no-store'});
  assert.equal(r.status, 200, path); assert.equal(new URL(r.url).protocol, 'https:');
  console.log(`PASS HTTPS 200 ${path}`);
}
const missing = await fetch(base + '/verification-missing-artwork/');
assert.equal(missing.status,404); assert((await missing.text()).includes('Jeremiah Arting'));
const code = await (await fetch(base+'/redirect.js',{cache:'no-store'})).text();
const config = await (await fetch(base+'/artworks.json',{cache:'no-store'})).json();
assert.equal(config.artworks.find(a=>a.id==='fiery').enabled,false);
assert.equal(config.artworks.find(a=>a.id==='fiery').destination,null);
async function execute(data) {
  const elements = Object.fromEntries(['status','name','open'].map(id=>[id,{hidden:true}])); let target;
  const context = vm.createContext({URL,URLSearchParams,document:{getElementById:id=>elements[id]},location:{pathname:'/fiery/',origin:base,search:'',replace:url=>{target=url;}},fetch:async()=>({ok:true,json:async()=>data})});
  await vm.runInContext(code,context); return {elements,target};
}
assert.equal((await execute(config)).target,undefined);
assert.equal((await execute({artworks:[{id:'fiery',name:'Fiery',enabled:true,destination:'https://example.com/approved-test'}]})).target,'https://example.com/approved-test');
console.log('PASS branded HTTPS 404, live Fiery disabled, published script redirect with synthetic configuration (no public destination changed).');
console.log('Production destination and mobile/browser/physical QR verification remain pending.');
