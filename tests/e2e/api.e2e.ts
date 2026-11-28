/**
 * Drives a running app over HTTP, the way browsers do. Start it first with the memory store:
 *   BN_STORE=memory SESSION_SECRET=e2e npm run dev
 *   npm run test:e2e
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeSession} from '../../lib/session-token';

const BASE=process.env.E2E_URL||'http://localhost:3000';
type Json=Record<string,any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** One browser: a signed-in host, or a guest who collects the bracket cookie on joining. */
function client(email?:string){
 const jar=new Map<string,string>();
 if(email)jar.set('bn_host',encodeSession({email,exp:Date.now()+3600_000},process.env.SESSION_SECRET||'e2e'));
 const headers=()=>({'Content-Type':'application/json',Origin:BASE,Cookie:[...jar].map(([k,v])=>`${k}=${v}`).join('; ')});
 return {
  async get(query=''):Promise<Json>{return (await fetch(BASE+'/api'+query,{headers:headers()})).json();},
  async post(body:Json):Promise<Json&{status:number}>{
   const response=await fetch(BASE+'/api',{method:'POST',headers:headers(),body:JSON.stringify(body)});
   for(const cookie of response.headers.getSetCookie()){const [pair]=cookie.split(';'),at=pair.indexOf('=');jar.set(pair.slice(0,at),pair.slice(at+1));}
   return {...await response.json(),status:response.status};
  },
 };
}
const entries=['Home Alone','Elf','Klaus','The Holiday'];

test('a group bracket runs from create to champion, with predictions and private totals',async()=>{
 const host=client('host@example.com'),pat=client('pat@example.com'),sam=client(),lee=client();
 assert.equal((await client().post({action:'create',title:'x',entries,mode:'group'})).status,401);
 const made=await host.post({action:'create',title:'Holiday movie cup',entries,mode:'group',seeded:true,predictions:true,visibility:'public'});
 assert.match(made.path,/^\/b\/holiday-movie-cup-[a-z0-9]{5}$/);
 const id=made.id,slug=made.path.slice(3);
 assert.equal((await sam.get('?id='+slug)).error,'The host is still setting up this bracket. Come back after it starts.');
 assert.equal((await sam.post({action:'start',id})).status,403);
 assert.equal((await host.post({action:'start',id})).status,200);

 for(const [player,name] of [[pat,'Pat'],[sam,'Sam'],[lee,'Lee']] as const)assert.equal((await player.post({action:'join',id,name})).status,200);
 assert.equal((await client().post({action:'vote',id,match:'0-0',entry:'x'})).status,403);
 let view=await sam.get('?id='+slug);
 assert.equal(view.participantCount,3);assert.equal(view.participant.name,'Sam');assert.equal(view.predictionsOpen,true);
 const [first,second]=view.matches;
 assert.deepEqual([first.a,first.b].map((e:string)=>view.order.indexOf(e)+1),[1,4]);

 const picks={'0-0':first.a,'0-1':second.a,'1-0':first.a};
 assert.equal((await pat.post({action:'predict',id,picks})).status,200);
 assert.equal((await sam.post({action:'predict',id,picks:{...picks,'0-0':first.b,'1-0':first.b}})).status,200);
 assert.equal((await lee.post({action:'predict',id,picks:{'0-0':first.a}})).status,400);

 await pat.post({action:'vote',id,match:'0-0',entry:first.a});
 await sam.post({action:'vote',id,match:'0-0',entry:first.b});
 await sam.post({action:'vote',id,match:'0-0',entry:first.a});
 await lee.post({action:'vote',id,match:'0-0',entry:first.a});
 view=await lee.get('?id='+id);
 assert.equal(view.matches[0].voters,3);assert.equal(view.matches[0].counts,null);assert.equal(view.matches[0].myVote,first.a);
 assert.equal((await pat.post({action:'close',id,match:'0-0'})).status,403);
 assert.equal((await host.post({action:'close',id,match:'0-0'})).status,200);
 view=await client().get('?id='+id);
 assert.deepEqual(view.matches[0].counts,{[first.a]:3,[first.b]:0});assert.deepEqual(view.matches[0].verdicts,['Unanimous']);
 assert.equal(view.predictionsOpen,false);
 assert.equal((await lee.post({action:'predict',id,picks})).status,400);
 assert.equal((await sam.post({action:'vote',id,match:'0-0',entry:first.b})).status,400);

 await pat.post({action:'vote',id,match:'0-1',entry:second.b});
 assert.equal((await host.post({action:'closeRound',id})).status,200);
 await pat.post({action:'vote',id,match:'1-0',entry:first.a});
 await host.post({action:'closeRound',id});
 view=await pat.get('?id='+id);
 assert.equal(view.status,'complete');assert.equal(view.matches.at(-1).winner,first.a);
 assert.deepEqual(view.me.score,{score:3,right:2,decided:3});
 assert.equal(view.me.recap.voted,3);assert.equal(view.me.recap.champion,true);
 const {board}=await pat.get('?id='+id+'&board=1');
 assert.deepEqual(board.map((row:Json)=>[row.name,row.score]),[['Pat',3],['Sam',0]]);

 const home=await pat.get();
 assert.equal(home.joined[0].title,'Holiday movie cup');assert.equal(home.brackets.length,0);
 const page=await (await fetch(BASE+made.path)).text();
 assert.match(page,/<title>Holiday movie cup · Bracket Nite<\/title>/);assert.match(page,/og:image/);assert.doesNotMatch(page,/noindex/);
 for(const path of [made.path+'/opengraph-image',made.path+'/card?kind=champion',made.path+'/card?kind=bracket',`${made.path}/card?kind=recap&p=${view.me.id}`]){
  const image=await fetch(BASE+path);assert.equal(image.status,200,path);assert.equal(image.headers.get('content-type'),'image/png');
 }
 assert.match(await (await fetch(BASE+'/sitemap.xml')).text(),new RegExp(slug));

 // A copy keeps the lineup, credits the original, and compares results.
 const copy=await pat.post({action:'copy',id,mode:'personal'});
 await pat.post({action:'start',id:copy.id});
 for(const [match,entry] of [['0-0',first.a],['0-1',second.a],['1-0',second.a]])assert.equal((await pat.post({action:'close',id:copy.id,match,winner:entry})).status,200);
 const mine=await pat.get('?id='+copy.id);
 assert.equal(mine.title,'Holiday movie cup · my picks');assert.equal(mine.visibility,'unlisted');
 assert.deepEqual([mine.original.same,mine.original.both,mine.original.sameChampion],[1,3,false]);
 assert.match(await (await fetch(BASE+copy.path)).text(),/noindex/);
 view=await client().get('?id='+id);
 assert.deepEqual(view.family.map((f:Json)=>f.wins),[1,1]);
});

test('a timed bracket shows its deadline and the host can change settings',async()=>{
 const host=client('timer@example.com');
 const {id}=await host.post({action:'create',title:'Timed',entries,mode:'group',roundHours:24});
 await host.post({action:'start',id});
 let view=await host.get('?id='+id);
 assert.ok(Date.parse(view.roundEnds)-Date.now()>23*3600_000);assert.equal(view.hostNotify,true);
 await host.post({action:'settings',id,roundHours:0,visibility:'public',hostNotify:false});
 view=await host.get('?id='+id);
 assert.equal(view.roundEnds,null);assert.equal(view.visibility,'public');assert.equal(view.hostNotify,false);
 assert.equal((await client().get('?id='+id)).hostNotify,undefined);
});

test('requests from other sites and oversized or unknown actions are refused',async()=>{
 const response=await fetch(BASE+'/api',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://evil.example'},body:'{}'});
 assert.equal(response.status,403);
 assert.equal((await client('host@example.com').post({action:'nope',id:'00000000-0000-4000-8000-000000000000'})).status,404);
 assert.equal((await fetch(BASE+'/api/cron')).status,401);
});
