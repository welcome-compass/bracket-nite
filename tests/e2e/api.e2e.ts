/**
 * Drives a running app over HTTP, the way browsers do. Start it first with the memory store:
 *   BN_STORE=memory SESSION_SECRET=e2e ADMIN_EMAILS=admin@example.com BN_WIKI_API=http://localhost:3999 npm run dev
 *   npm run test:e2e
 * Wikipedia is played by a stand-in on port 3999, started by the pictures test.
 */
import {test} from 'node:test';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {encodeSession} from '../../lib/session-token';

const BASE=process.env.E2E_URL||'http://localhost:3000';
type Json=Record<string,any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** One browser: signed in with an email, or a signed-out visitor who can only watch. */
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
 const host=client('host@example.com'),pat=client('pat@example.com'),sam=client('sam@example.com'),lee=client('lee@example.com');
 assert.equal((await client().post({action:'create',title:'x',entries,mode:'group'})).status,401);
 const made=await host.post({action:'create',title:'Holiday movie cup',entries,mode:'group',seeded:true,predictions:true,visibility:'public'});
 assert.match(made.path,/^\/b\/holiday-movie-cup-[a-z0-9]{5}$/);
 const id=made.id,slug=made.path.slice(3);
 assert.equal((await sam.get('?id='+slug)).error,'The host is still setting up this bracket. Come back after it starts.');
 assert.equal((await sam.post({action:'start',id})).status,403);
 assert.equal((await host.post({action:'start',id})).status,200);

 const guest=await client().post({action:'join',id,name:'Guest'});
 assert.equal(guest.status,401);assert.match(guest.error,/Sign in/);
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

test('players react and comment; comments wait for the result and the host can remove them',async()=>{
 const host=client('react@example.com'),sam=client('sam@example.com'),lee=client('lee@example.com');
 const {id}=await host.post({action:'create',title:'Reactions',entries,mode:'group',seeded:true});
 await host.post({action:'start',id});
 await sam.post({action:'join',id,name:'Sam'});await lee.post({action:'join',id,name:'Lee'});
 assert.equal((await client().post({action:'react',id,match:'0-0',kind:'tough'})).status,403);
 assert.equal((await sam.post({action:'react',id,match:'0-0',kind:'nope'})).status,400);
 assert.equal((await sam.post({action:'react',id,match:'1-0',kind:'tough'})).status,400);
 assert.equal((await sam.post({action:'react',id,match:'0-0',kind:'tough',note:'x'.repeat(81)})).status,400);
 assert.equal((await sam.post({action:'react',id,match:'0-0',kind:'tough',note:'  Elf by   a mile '})).status,200);
 assert.equal((await sam.post({action:'react',id,match:'0-0',kind:'robbed',note:'Elf by a mile'})).status,200);
 assert.equal((await lee.post({action:'react',id,match:'0-0',kind:'robbed',note:'No contest'})).status,200);
 let view=await sam.get('?id='+id);
 assert.deepEqual(view.matches[0].reactions,{robbed:2});
 assert.deepEqual(view.matches[0].myReaction,{kind:'robbed',note:'Elf by a mile'});
 assert.deepEqual(view.matches[0].notes,[]);assert.equal(view.notesAllowed,true);

 await sam.post({action:'vote',id,match:'0-0',entry:view.matches[0].a});
 await host.post({action:'close',id,match:'0-0'});
 view=await client().get('?id='+id);
 assert.deepEqual(view.matches[0].notes.map((n:Json)=>[n.name,n.note]).sort(),[['Lee','No contest'],['Sam','Elf by a mile']]);
 assert.equal(view.matches[0].myReaction,null);
 const samId=(await sam.get('?id='+id)).participant.id;
 // Lee can't remove Sam's; the host can without having joined; Lee can remove their own.
 await lee.post({action:'unreact',id,match:'0-0',participant:samId});
 assert.equal((await client().get('?id='+id)).matches[0].notes.length,1);
 assert.equal((await host.post({action:'unreact',id,match:'0-0',participant:samId})).status,200);
 view=await client().get('?id='+id);
 assert.deepEqual(view.matches[0].notes,[]);assert.deepEqual(view.matches[0].reactions,{});
 assert.equal((await client().post({action:'unreact',id,match:'0-0'})).status,403);

 // A public bracket shows no comment that was not checked on the way in.
 await host.post({action:'settings',id,visibility:'public'});
 const open=await lee.post({action:'react',id,match:'0-1',kind:'love',note:'Both great'});
 view=await lee.get('?id='+id);
 if(view.ai)assert.equal(view.notesAllowed,true);
 else{assert.equal(open.error,'Comments are off for this public bracket.');assert.equal(view.notesAllowed,false);}
 assert.equal((await lee.post({action:'react',id,match:'0-1',kind:'love'})).status,200);
});

test('the host adds, swaps and removes Wikipedia pictures; nobody else can',async()=>{
 const asked:string[]=[];
 const wikipedia=createServer((req,res)=>{
  const search=new URL(req.url!,'http://x').searchParams.get('gsrsearch')||'';asked.push(search);
  const file=/^Klaus/.test(search)?null:search.replace(/\W+/g,'_');
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify(file?{query:{pages:{'1':{title:search+' (article)',index:1,thumbnail:{source:`https://upload.wikimedia.org/wikipedia/en/${file}.jpg?utm=1`}}}}}:{batchcomplete:''}));
 }).listen(3999);
 try{
  const host=client('pictures@example.com');
  const made=await host.post({action:'create',title:'Pictures',entries,mode:'personal',seeded:true});
  const id=made.id;
  assert.equal((await client('other@example.com').post({action:'pictures',id})).status,403);
  const found=await host.post({action:'pictures',id,kind:'film'});
  assert.deepEqual([found.found,found.missing],[3,1]);
  let view=await host.get('?id='+id);
  const byName=()=>Object.fromEntries(view.entries.map((e:Json)=>[e.name,e]));
  assert.deepEqual(byName().Elf.image,{url:'https://upload.wikimedia.org/wikipedia/en/Elf_film.jpg',page:'Elf film (article)'});
  assert.equal(byName().Klaus.image,undefined);
  assert.deepEqual(asked.filter(q=>/^Klaus/.test(q)),['Klaus film','Klaus']);

  const klaus=byName().Klaus.id,elf=byName().Elf.id;
  assert.equal((await host.post({action:'pictures',id,entry:klaus,query:'Klaus 2019'})).error,'No picture found for that. Try different words.');
  assert.equal((await host.post({action:'pictures',id,entry:klaus,query:'Santa origin story'})).status,200);
  assert.equal((await host.post({action:'pictures',id,entry:elf,remove:true})).status,200);
  assert.equal((await host.post({action:'pictures',id,entry:'nope',remove:true})).status,400);
  view=await host.get('?id='+id);
  assert.equal(byName().Klaus.image.page,'Santa origin story (article)');assert.equal(byName().Elf.image,undefined);

  // Share images still render when a picture can't be fetched.
  await host.post({action:'start',id});
  assert.equal((await fetch(BASE+made.path+'/opengraph-image')).headers.get('content-type'),'image/png');
  // A copy carries the pictures; clearing removes them all.
  const copy=await host.post({action:'copy',id,mode:'group'});
  assert.equal((await host.get('?id='+copy.id)).entries.filter((e:Json)=>e.image).length,3);
  await host.post({action:'pictures',id,clear:true});
  assert.equal((await host.get('?id='+id)).entries.filter((e:Json)=>e.image).length,0);
 }finally{wikipedia.close();}
});

test('a host archives, restores and deletes their own bracket; nobody else can',async()=>{
 const host=client('tidy@example.com'),sam=client('sam@example.com');
 const made=await host.post({action:'create',title:'Tidy up',entries,mode:'group',visibility:'public'});
 const id=made.id;
 await host.post({action:'start',id});await sam.post({action:'join',id,name:'Sam'});
 assert.equal((await sam.post({action:'archive',id,on:true})).status,403);
 assert.equal((await sam.post({action:'delete',id})).status,403);
 assert.equal((await host.post({action:'archive',id,on:true})).status,200);
 const view=await sam.get('?id='+id);
 assert.equal(view.archived,true);assert.equal(view.visibility,'unlisted');assert.equal(view.participant.name,'Sam');
 assert.equal((await host.get()).brackets.find((b:Json)=>b.id===id).archived,true);
 assert.doesNotMatch(await (await fetch(BASE+'/sitemap.xml')).text(),new RegExp(made.path.slice(3)));
 await host.post({action:'archive',id,on:false});
 assert.equal((await host.get('?id='+id)).archived,false);
 assert.equal((await host.post({action:'delete',id})).status,200);
 assert.equal((await host.post({action:'delete',id})).status,404);
 assert.equal((await host.get()).brackets.some((b:Json)=>b.id===id),false);
 assert.equal((await fetch(BASE+'/api?id='+id)).status,404);
});

test('the admin page opens only for designated accounts, then lists, moderates, deletes and keeps a log',async()=>{
 const as=(email:string|null)=>(_:unknown,query='',body?:Json)=>fetch(BASE+'/api/admin'+query,{method:body?'POST':'GET',headers:{Origin:BASE,'Content-Type':'application/json',...(email?{Cookie:'bn_host='+encodeSession({email,exp:Date.now()+3600_000},process.env.SESSION_SECRET||'e2e')}:{})},body:body?JSON.stringify(body):undefined});
 const admin=as('admin@example.com'),gone={action:'delete',id:'00000000-0000-4000-8000-000000000000'};
 assert.equal((await as(null)(0)).status,401);assert.equal((await as(null)(0,'',gone)).status,401);
 // Signed in is not enough, and neither is the old bearer token.
 assert.equal((await as('sam@example.com')(0)).status,403);assert.equal((await as('sam@example.com')(0,'',gone)).status,403);
 assert.equal((await fetch(BASE+'/api/admin',{headers:{Authorization:'Bearer e2e'}})).status,401);

 const wikipedia=createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({query:{pages:{'1':{title:'Article',index:1,thumbnail:{source:'https://upload.wikimedia.org/a/b.jpg'}}}}}));}).listen(3999);
 const host=client('moderated@example.com'),sam=client('sam@example.com');
 const {id}=await host.post({action:'create',title:'Needs a look',entries,mode:'group',visibility:'public'});
 try{await host.post({action:'pictures',id});}finally{wikipedia.close();}
 await host.post({action:'start',id});await sam.post({action:'join',id,name:'Sam'});
 // A public bracket only takes comments that were checked, so comment before it would matter: unlisted here.
 await host.post({action:'settings',id,visibility:'unlisted'});
 await sam.post({action:'react',id,match:'0-0',kind:'tough',note:'Something rude'});
 await host.post({action:'settings',id,visibility:'public'});

 let overview=await (await admin(0)).json();
 const row=overview.brackets.find((b:Json)=>b.id===id);
 assert.deepEqual([row.owner,row.status,row.visibility,row.players,row.pictures,row.comments],['moderated@example.com','active','public',1,4,1]);
 assert.deepEqual(overview.hosts.find((h:Json)=>h.owner==='moderated@example.com').brackets,1);
 assert.ok(overview.week.create>=1&&overview.month.join>=1);

 let detail=await (await admin(0,'?id='+id)).json();
 assert.equal(detail.pictures.length,4);
 assert.deepEqual([detail.comments[0].name,detail.comments[0].note],['Sam','Something rude']);
 assert.equal((await admin(0,'',{action:'picture',id,entry:detail.pictures[0].entry})).status,200);
 assert.equal((await admin(0,'',{action:'comment',id,match:'0-0',participant:detail.comments[0].participant})).status,200);
 assert.equal((await admin(0,'',{action:'unlist',id})).status,200);
 detail=await (await admin(0,'?id='+id)).json();
 assert.equal(detail.pictures.length,3);assert.equal(detail.comments.length,0);
 assert.equal((await sam.get('?id='+id)).visibility,'unlisted');
 assert.equal((await admin(0,'',{action:'nope',id})).status,400);

 assert.equal((await admin(0,'',{action:'delete',id})).status,200);
 overview=await (await admin(0)).json();
 assert.equal(overview.brackets.some((b:Json)=>b.id===id),false);
 assert.equal((await fetch(BASE+'/api?id='+id)).status,404);
 assert.equal(overview.admin,'admin@example.com');
 assert.deepEqual(overview.log.filter((a:Json)=>a.tournament===id).map((a:Json)=>[a.admin,a.action,a.title,a.owner]).reverse(),
  ['picture','comment','unlist','delete'].map(action=>['admin@example.com',action,'Needs a look','moderated@example.com']));
 assert.deepEqual(overview.log.find((a:Json)=>a.tournament===id&&a.action==='comment').detail,{player:'Sam',comment:'Something rude'});
 assert.match(await (await fetch(BASE+'/admin')).text(),/noindex/);
});

test('a bracket from a sourced list carries its credit, which survives a copy and lapses when the field is replaced',async()=>{
 const host=client('lists@example.com');
 const page=await (await fetch(BASE+'/lists')).text();
 assert.match(page,/The New York Times/);assert.match(page,/new\?starter=century-nyt&amp;size=32/);
 const field=['Parasite','Mulholland Drive','There Will Be Blood','Moonlight'];
 const made=await host.post({action:'create',title:'Century cup',entries:field,mode:'group',seeded:true,starter:'century-nyt'});
 assert.equal((await host.get('?id='+made.id)).basedOn,'century-nyt');
 const copy=await host.post({action:'copy',id:made.id,mode:'personal'});
 assert.equal((await host.get('?id='+copy.id)).basedOn,'century-nyt');
 // A house list, an unknown id, or a field that isn't the list earns no credit.
 for(const starter of ['pizza-toppings','nope'])assert.equal((await host.get('?id='+(await host.post({action:'create',title:'x',entries:field,mode:'group',starter})).id)).basedOn,undefined);
 assert.equal((await host.get('?id='+(await host.post({action:'create',title:'x',entries,mode:'group',starter:'century-nyt'})).id)).basedOn,undefined);
 assert.equal((await host.post({action:'setup',id:made.id,entries})).status,200);
 assert.equal((await host.get('?id='+made.id)).basedOn,undefined);
});
