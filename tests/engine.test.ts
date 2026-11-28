import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generate,close,closeRound,compare,currentRound,due,publicView,predictionsOpen,recapOf,scorePicks,seedSlots,upgrade,validateEntries,validatePicks,verdicts,ready,type Tournament} from '../lib/engine';

function tournament(n:number,mode:'personal'|'group'='personal',extra:Partial<Tournament>={}):Tournament{
 const entries=Array.from({length:n},(_,i)=>({id:String(i),name:'Entry '+i,watched:false}));
 const t:Tournament={title:'Test',mode,watch:true,status:'active',entries,order:entries.map(e=>e.id),matches:[],...extra};
 t.matches=generate(t.order,t.seeded);return t;
}
const viewer={host:false,participant:null,myVotes:{},voters:{}};

for(const n of [2,3,8,64])test(n+' entrants produces a valid complete tournament',()=>{const t=tournament(n);assert.equal(t.matches.filter(m=>m.bye).length,2**Math.ceil(Math.log2(n))-n);let steps=0;while(t.status!=='complete'){const m=t.matches.find(ready);assert.ok(m);close(t,m.id,m.a!);steps++;}assert.equal(steps,n-1);assert.ok(t.matches.at(-1)?.winner);});
test('all sizes 2–64 finish without stuck matchups, seeded or not',()=>{for(const seeded of [false,true])for(let n=2;n<=64;n++){const t=tournament(n,'personal',{seeded});assert.equal(new Set(t.matches.filter(m=>m.round===0).flatMap(m=>[m.a,m.b]).filter(Boolean)).size,n);while(t.status!=='complete'){const available=t.matches.filter(ready);assert.ok(available.length);const m=available.at(-1)!;close(t,m.id,m.b!);}assert.equal(t.matches.filter(m=>m.closed&&!m.bye).length,n-1);}});
test('seeding keeps the favorites apart and gives byes to the top seeds',()=>{
 assert.deepEqual(seedSlots(8),[1,8,4,5,2,7,3,6]);
 const t=tournament(5,'personal',{seeded:true}),first=t.matches.filter(m=>m.round===0);
 assert.deepEqual(first.map(m=>[m.a,m.b]),[['0',null],['3','4'],['1',null],['2',null]]);
 assert.deepEqual(first.filter(m=>m.bye).map(m=>m.winner),['0','1','2']);
});
test('group votes decide, ties need a pick, and counts are frozen at close',()=>{
 const t=tournament(4,'group'),[m,n]=t.matches;
 assert.throws(()=>close(t,m.id,undefined,{}));
 assert.throws(()=>close(t,m.id,'bogus',{[m.a!]:1,[m.b!]:1}));
 close(t,m.id,m.a!,{[m.a!]:1,[m.b!]:3});assert.equal(m.winner,m.b);assert.deepEqual(m.counts,{[m.a!]:1,[m.b!]:3});assert.ok(!m.tiebreak);
 close(t,n.id,n.a!,{[n.a!]:2,[n.b!]:2});assert.equal(n.winner,n.a);assert.ok(n.tiebreak);
 assert.throws(()=>close(t,m.id,m.a!));
});
test('the public view hides running totals and other players',()=>{
 const t=tournament(2,'group',{participants:{p:{name:'Pat',hash:'private'}},votes:{'0-0':{p:'0'}},ref:'x'}),m=t.matches[0];
 const open=publicView(t,{...viewer,myVotes:{[m.id]:m.b!},voters:{[m.id]:5}}),raw=open as Record<string,unknown>;
 assert.equal(raw.votes,undefined);assert.equal(raw.participants,undefined);assert.equal(raw.ref,undefined);
 assert.equal(open.matches[0].counts,null);assert.equal(open.matches[0].voters,5);assert.equal(open.matches[0].myVote,m.b);
 close(t,m.id,m.a!,{[m.a!]:4,[m.b!]:1});
 const closed=publicView(t,viewer);assert.equal(closed.matches[0].counts?.[m.a!],4);assert.equal(closed.matches[0].voters,null);assert.deepEqual(closed.matches[0].verdicts,['Landslide']);
});
test('verdicts call out upsets, unanimous votes and one-vote finishes',()=>{
 const t=tournament(8,'group',{seeded:true}),m=t.matches[0];
 close(t,m.id,undefined,{[m.a!]:2,[m.b!]:3});assert.deepEqual(verdicts(t,m),['Upset','Decided by one vote']);
 const n=t.matches[1];close(t,n.id,undefined,{[n.a!]:3});assert.deepEqual(verdicts(t,n),['Unanimous']);
 const o=t.matches[2];close(t,o.id,o.a!,{});assert.deepEqual(verdicts(t,o),['No votes cast']);
 assert.deepEqual(verdicts(tournament(8,'group'),t.matches[3]),[]);
});
test('timed rounds close on the deadline, break ties by seed and set the next deadline',()=>{
 const start=Date.parse('2026-12-01T00:00:00Z'),t=tournament(4,'group',{roundHours:24,roundEnds:'2026-12-02T00:00:00.000Z'});
 assert.equal(due(t,start),false);assert.equal(due(t,start+25*3600_000),true);
 closeRound(t,{'0-0':{'1':2,'0':1}},start+25*3600_000);
 assert.equal(t.matches[0].winner,'1');assert.equal(t.matches[1].winner,'2');assert.ok(t.matches[1].tiebreak);
 assert.equal(currentRound(t),1);assert.equal(t.roundEnds,new Date(start+49*3600_000).toISOString());
 closeRound(t,{},start+50*3600_000);assert.equal(t.status,'complete');assert.equal(t.roundEnds,null);assert.equal(due(t,start+99*3600_000),false);
});
test('closing one matchup early does not move the round deadline',()=>{
 const t=tournament(4,'group',{roundHours:24,roundEnds:'2026-12-02T00:00:00.000Z'});
 close(t,'0-0','0',{'0':1},0);assert.equal(t.roundEnds,'2026-12-02T00:00:00.000Z');
 close(t,'0-1','2',{'2':1},0);assert.equal(t.roundEnds,new Date(24*3600_000).toISOString());
});
test('predictions must be a complete, consistent bracket and score double each round',()=>{
 const t=tournament(4,'group',{predictions:true});
 assert.ok(predictionsOpen(t));
 assert.throws(()=>validatePicks(t,{'0-0':'0','0-1':'2'}));
 assert.throws(()=>validatePicks(t,{'0-0':'0','0-1':'2','1-0':'3'}));
 const picks=validatePicks(t,{'0-0':'0','0-1':'2','1-0':'2',extra:'x'});assert.deepEqual(Object.keys(picks),['0-0','0-1','1-0']);
 close(t,'0-0','1',{'1':1});assert.equal(predictionsOpen(t),false);
 close(t,'0-1','2',{'2':1});close(t,'1-0','2',{'2':1});
 assert.deepEqual(scorePicks(t,picks),{score:3,right:2,decided:3});
});
test('a player recap finds agreement, hot takes and lone votes',()=>{
 const t=tournament(4,'group');
 close(t,'0-0',undefined,{'0':4,'1':1});close(t,'0-1',undefined,{'2':2,'3':3});close(t,'1-0',undefined,{'0':3,'3':2});
 const recap=recapOf(t,{'0-0':'1','0-1':'3','1-0':'0'});
 assert.equal(recap.voted,3);assert.equal(recap.withGroup,2);assert.deepEqual(recap.loneWolf,['Entry 1']);
 assert.equal(recap.hotTake?.pick,'Entry 1');assert.equal(recap.champion,true);
});
test('a copy compares with its original only when the lineup matches',()=>{
 const a=tournament(4),b=tournament(4);
 for(const [t,final] of [[a,'0'],[b,'2']] as const){close(t,'0-0','0');close(t,'0-1','2');close(t,'1-0',final);}
 assert.deepEqual(compare(a,b),{same:2,both:3,theirChampion:'Entry 2',sameChampion:false});
 assert.equal(compare(a,{...b,order:['3','2','1','0']}),null);
});
test('old single-row brackets get their vote counts frozen',()=>{
 const t=tournament(2,'group');t.matches[0].winner='1';t.matches[0].closed=true;t.votes={'0-0':{p:'1',q:'1',r:'0'}};
 assert.deepEqual(upgrade(t).matches[0].counts,{'0':1,'1':2});
});
test('validate counts, blanks, lengths and duplicate names',()=>{assert.throws(()=>validateEntries(['one']));assert.throws(()=>validateEntries(['one','ONE']));assert.throws(()=>validateEntries(['','two']));assert.throws(()=>validateEntries(['x'.repeat(121),'two']));assert.deepEqual(validateEntries([' one ','two']),['one','two']);});
