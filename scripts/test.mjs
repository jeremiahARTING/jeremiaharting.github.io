import {readFileSync, existsSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const script = readFileSync('redirect.js', 'utf8');
const config = JSON.parse(readFileSync('artworks.json', 'utf8'));
const ids = new Set();
for (const a of config.artworks) {
  assert.match(a.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert(!ids.has(a.id)); ids.add(a.id);
  assert.equal(typeof a.enabled, 'boolean'); assert(a.name);
  assert(existsSync(`${a.id}/index.html`));
  if(a.enabled) { const u = new URL(a.destination); assert.equal(u.protocol,'https:'); assert(!u.username && !u.password); if (u.hostname === 'jeremiaharting.github.io') { assert.equal(u.pathname, '/'+a.id+'/experience/'); assert(!u.search && !u.hash); assert(existsSync('.'+u.pathname+'index.html')); } assert(!/(trycloudflare\.com|ngrok[^.]*\.)/i.test(u.hostname), 'Testing tunnels must not be production destinations'); }
}
async function run(artwork, {failure=false, search=''}={}) {
  let target;
  const elements = Object.fromEntries(['status','name','open'].map(id=>[id,{hidden:true}]));
  const context = vm.createContext({URL, URLSearchParams, document:{getElementById:id=>elements[id]}, location:{pathname:'/fiery/',origin:'https://jeremiaharting.github.io',search,replace:url=>{target=url;}}, fetch:async (url,options)=>{assert.equal(options.cache,'no-store'); return {ok:!failure,json:async()=>({artworks:[artwork]})};}});
  await vm.runInContext(script,context);
  return {target,elements};
}
const active={id:'fiery',name:'Fiery',enabled:true,destination:'https://example.com/art'};
assert.equal((await run(active)).target,active.destination);
assert.equal((await run({...active,destination:'https://example.org/new'})).target,'https://example.org/new');
assert.equal((await run({...active,enabled:false})).target,undefined);
assert.equal((await run(active,{failure:true})).target,undefined);
assert.equal((await run({...active,destination:'javascript:alert(1)'})).target,undefined);
assert.equal((await run({...active,destination:'https://jeremiaharting.github.io/fiery/'})).target,undefined);
assert.equal((await run(active,{search:'?preview=1'})).target,undefined);
assert.equal((await run({...active,destination:'https://jeremiaharting.github.io/fiery/experience/'})).target,'https://jeremiaharting.github.io/fiery/experience/');
assert.equal((await run({...active,destination:'https://jeremiaharting.github.io/other/experience/'})).target,undefined);
assert.equal((await run(config.artworks[0])).target,config.artworks[0].enabled ? config.artworks[0].destination : undefined);
console.log('PASS: configuration, routes, redirect, changed destination, disabled state, fetch failure, unsafe URL, loop prevention, preview, Fiery configured state');
