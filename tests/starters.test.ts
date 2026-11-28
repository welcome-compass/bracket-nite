import {test} from 'node:test';
import assert from 'node:assert/strict';
import {drawnFrom,featured,fieldOf,sourcesOf,starters} from '../lib/starters';

test('every starter is a playable field, and a sourced one credits exactly one ranking',()=>{
 assert.equal(new Set(starters.map(s=>s.id)).size,starters.length);
 for(const s of starters){
  assert.ok(s.entries.length>=2&&s.entries.length<=32,s.id);
  assert.equal(new Set(s.entries.map(e=>e.toLowerCase())).size,s.entries.length,s.id+' repeats an entry');
  if(s.group==='house')assert.equal(s.sources,undefined);
  else{assert.equal(s.sources?.length,1,s.id+' must not blend sources');assert.match(s.sources![0].url,/^https:\/\//);assert.ok(!s.title.includes(s.sources![0].name.replace(/^the /i,'')),s.id+' is named after its source');}
 }
 for(const id of featured)assert.ok(starters.some(s=>s.id===id),id);
});
test('a starter offers its top 16, or its top 32 when asked and available',()=>{
 const nyt=starters.find(s=>s.id==='century-nyt')!,poll=starters.find(s=>s.id==='alltime-sight-and-sound')!;
 assert.equal(fieldOf(nyt).length,16);assert.equal(fieldOf(nyt,32).length,32);assert.equal(fieldOf(nyt,7).length,16);assert.equal(fieldOf(poll,32).length,16);
});
test('the credit holds only while most of the field comes from the list',()=>{
 const nyt=starters.find(s=>s.id==='century-nyt')!;
 assert.equal(drawnFrom('century-nyt',fieldOf(nyt)),'century-nyt');
 assert.equal(drawnFrom('century-nyt',['parasite ','Moonlight','Elf']),'century-nyt');
 assert.equal(drawnFrom('century-nyt',['Parasite','Elf','Klaus']),undefined);
 assert.equal(drawnFrom('pizza-toppings',['Pepperoni']),undefined);assert.equal(drawnFrom(undefined,['Parasite']),undefined);
 assert.equal(sourcesOf('pizza-toppings'),null);assert.equal(sourcesOf('century-nyt')?.[0].name,'The New York Times');
});
