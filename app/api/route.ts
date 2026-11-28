import {after} from 'next/server';
import {readSession} from '@/lib/auth';
import {aiReady,announce,articleTitles,captions,fitForPublic,fitNote,tasteProfile} from '@/lib/ai';
import {findPicture,findPictures} from '@/lib/wiki';
import {announceProgress,hash,identify,pathOf,settle,slugFor,viewFor,roundCount,roundName} from '@/lib/brackets';
import {REACTIONS,championOf,close,closeRound,currentRound,deadline,fail,generate,ready,recapOf,validateEntries,validatePicks,predictionsOpen,verdicts,type Tournament} from '@/lib/engine';
import {DbError,isUuid,store,type Visibility} from '@/lib/store';
export const dynamic='force-dynamic';

const ROUND_HOURS=[12,24,48,72,168];
const CLIENT_EVENTS=['share','card','cta','ref_visit'];
const token=()=>crypto.randomUUID()+crypto.randomUUID();
function cookieSecret(req:Request,id:string){return req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('bn_'+id+'='))?.split('=').slice(1).join('=')||'';}
function response(data:unknown,status=200,cookie?:string){return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',...(cookie?{'Set-Cookie':cookie}:{})}})}
function cookie(id:string,value:string,req:Request){return `bn_${id}=${value}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=31536000${new URL(req.url).protocol==='https:'?'; Secure':''}`;}
/** A stable, anonymous handle for rate limits and analytics. Not reversible to an IP or an email. */
async function actorOf(req:Request,account:string|null){return (await hash((account||req.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown')+'|'+(process.env.SESSION_SECRET||''))).slice(0,24);}
const hours=(value:unknown)=>ROUND_HOURS.includes(Number(value))?Number(value):null;
const visibilityOf=(value:unknown):Visibility=>value==='public'?'public':'unlisted';
async function requirePublicFit(t:Tournament){if(!await fitForPublic(t.title,t.entries.map(e=>e.name)))fail('This bracket can’t be listed publicly, so it stays unlisted.');}

export async function GET(req:Request){try{
 const account=(await readSession())?.email||null;const params=new URL(req.url).searchParams,id=params.get('id');
 if(!id){
  const [brackets,joined]=account?await Promise.all([store().owned(account),store().joined(account)]):[[],[]];
  return response({user:account?{name:account}:null,brackets,joined,ai:aiReady()});
 }
 let row=await store().find(id);if(!row)return response({error:'This bracket could not be found.'},404);
 if(row.data.status==='draft'&&account!==row.owner)return response({error:'The host is still setting up this bracket. Come back after it starts.'},403);
 row=await settle(row);
 if(params.has('board'))return response({board:row.data.predictions?await store().leaderboard(row.id,20):[]});
 return response(await viewFor(row,{account,secret:cookieSecret(req,row.id)}));
 }catch(e){console.error(e);return response({error:'Could not load your bracket. Please try again.'},500)}}

export async function POST(req:Request){try{
 if(req.headers.get('origin')!==new URL(req.url).origin)return response({error:'Please use this app to make changes.'},403);
 if(Number(req.headers.get('content-length')||0)>40000)return response({error:'Request is too large.'},413);
 const body=await req.json() as any;const account=(await readSession())?.email||null;const s=store();
 const ref=typeof body.ref==='string'&&isUuid(body.ref)?body.ref:null;

 if(body.action==='event'){
  if(CLIENT_EVENTS.includes(body.name))await s.log({name:body.name,tournament:isUuid(String(body.id))?body.id:null,actor:await actorOf(req,account),ref,meta:typeof body.via==='string'?{via:body.via.slice(0,20)}:undefined});
  return response({ok:true});
 }

 if(body.action==='create'||body.action==='copy'){
  if(!account)return response({error:'Sign in with your email to create a bracket.'},401);
  let t:Tournament,visibility:Visibility='unlisted';
  if(body.action==='copy'){
   const source=await s.find(String(body.id));if(!source)return response({error:'Original bracket not found.'},404);const original=source.data;
   if(original.status==='draft'&&source.owner!==account)return response({error:'This bracket is not ready to copy.'},403);
   const mode=body.mode==='group'?'group':'personal';
   t={title:(original.title.replace(/ · (my picks|our vote)$/,'')+(mode==='group'?' · our vote':' · my picks')).slice(0,100),mode,watch:original.watch,status:'draft',
    entries:original.entries.map(e=>({...e,watched:false})),order:original.order,seeded:original.seeded,matches:[],source:source.id,root:original.root||source.id};
  }else{
   const names=validateEntries(body.entries);
   if(typeof body.title!=='string'||!body.title.trim()||body.title.length>100)fail('Give your bracket a title of 1–100 characters.');
   if(!['group','personal'].includes(body.mode))fail('Choose how you’re playing.');
   const entries=names.map(name=>({id:crypto.randomUUID(),name,watched:false}));
   const group=body.mode==='group';
   t={title:body.title.trim(),mode:body.mode,watch:!!body.watch,status:'draft',entries,order:entries.map(e=>e.id),matches:[],seeded:!!body.seeded,
    predictions:group&&!!body.predictions,roundHours:group?hours(body.roundHours):null};
   if(!t.seeded)for(let i=t.order.length-1;i>0;i--){const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));[t.order[i],t.order[j]]=[t.order[j],t.order[i]];}
   visibility=visibilityOf(body.visibility);if(visibility==='public')await requirePublicFit(t);
  }
  if(ref)t.ref=ref;
  t.matches=generate(t.order,t.seeded);
  const row={id:crypto.randomUUID(),owner:account,data:t,slug:slugFor(t.title),visibility};
  await s.insert(row);
  await s.log({name:body.action,tournament:row.id,actor:await actorOf(req,account),ref:ref||t.source,meta:{mode:t.mode,entries:t.entries.length}});
  return response({id:row.id,path:pathOf(row)});
 }

 const key=String(body.id||'');
 for(let attempt=0;attempt<5;attempt++){
  let row=await s.find(key);if(!row)return response({error:'Bracket not found.'},404);
  row=await settle(row);
  const t=row.data,id=row.id,host=account===row.owner,roundBefore=currentRound(t),statusBefore=t.status;
  const identity={account,secret:cookieSecret(req,id)};
  let save=true,setCookie:string|undefined,result:Record<string,unknown>={ok:true};
  if(['setup','start','close','closeRound','watched','settings','pictures','archive','delete'].includes(body.action)&&!host)return response({error:'Only the host can do that.'},403);

  if(body.action==='delete'){
   await s.remove(id);
   await s.log({name:'delete',actor:await actorOf(req,account),meta:{status:t.status,mode:t.mode}});
   return response({ok:true});
  }
  if(body.action==='archive'){
   // Archiving also unlists, so the bracket leaves the gallery and search engines.
   t.archived=!!body.on;if(t.archived)row.visibility='unlisted';
  }else if(body.action==='setup'){
   if(t.status!=='draft')fail('Entries are locked once play begins.');
   if(body.entries){const names=validateEntries(body.entries);t.entries=names.map(name=>({id:crypto.randomUUID(),name,watched:false}));t.order=t.entries.map(e=>e.id);}
   if(body.order){if(!Array.isArray(body.order)||body.order.length!==t.entries.length||new Set(body.order).size!==t.entries.length||body.order.some((v:string)=>!t.entries.some(e=>e.id===v)))fail('Invalid entry arrangement.');t.order=body.order;}
   if(typeof body.seeded==='boolean')t.seeded=body.seeded;
   t.matches=generate(t.order,t.seeded);
  }else if(body.action==='start'){
   if(t.status!=='draft')fail('This bracket has already started.');
   t.status='active';if(t.roundHours)t.roundEnds=deadline(t.roundHours);
   const tags=await captions(t.title,t.entries.map(({id,name})=>({id,name})));for(const e of t.entries)if(tags[e.id])e.tag=tags[e.id];
  }else if(body.action==='settings'){
   if('visibility' in body){row.visibility=visibilityOf(body.visibility);if(row.visibility==='public')await requirePublicFit(t);}
   if('hostNotify' in body)t.hostNotify=!!body.hostNotify;
   if('roundHours' in body&&t.mode==='group'&&t.status!=='complete'){t.roundHours=hours(body.roundHours);t.roundEnds=t.roundHours&&t.status==='active'?deadline(t.roundHours):null;}
  }else if(body.action==='pictures'){
   const entry=body.entry?t.entries.find(e=>e.id===body.entry):null;
   if(body.entry&&!entry)fail('Entry not found.');
   if(entry&&body.remove)delete entry.image;
   else if(entry){
    const picture=typeof body.query==='string'&&body.query.trim()?await findPicture(body.query.trim()):null;
    if(!picture)fail('No picture found for that. Try different words.');
    entry.image=picture;
   }else if(body.clear)for(const e of t.entries)delete e.image;
   else{
    const kind=typeof body.kind==='string'?body.kind.trim().slice(0,40):'',missing=t.entries.filter(e=>!e.image);
    const titles=await articleTitles(t.title,missing.map(({id,name})=>({id,name})));
    const found=await findPictures(missing.map(e=>({id:e.id,terms:[titles[e.id],kind?`${e.name} ${kind}`:'',e.name].filter(Boolean)})));
    for(const e of missing)if(found[e.id])e.image=found[e.id];
    result={ok:true,found:Object.keys(found).length,missing:missing.length-Object.keys(found).length};
   }
  }else if(body.action==='watched'){
   if(!t.watch)fail('Watched marks are disabled.');const entry=t.entries.find(e=>e.id===body.entry);if(!entry)fail('Entry not found.');entry.watched=!!body.watched;
  }else if(body.action==='close'){
   const match=String(body.match);
   close(t,match,body.winner,t.mode==='group'?(await s.tally(id,[match]))[match]:undefined);
  }else if(body.action==='closeRound'){
   if(t.mode!=='group')fail('Only group brackets close a round at once.');
   closeRound(t,await s.tally(id,t.matches.filter(m=>m.round===roundBefore&&ready(m)).map(m=>m.id)));
  }else if(body.action==='join'){
   save=false;
   if(t.mode!=='group'||t.status!=='active')fail('This bracket is not accepting votes.');
   if(typeof body.name!=='string'||!body.name.trim()||body.name.length>40)fail('Use a nickname of 1–40 characters.');
   if(!await identify(row,identity)){
    if(await s.participantCount(id)>=20000)fail('This bracket has reached its participant limit.');
    const player={id:crypto.randomUUID(),name:body.name.trim(),notify:!!account&&!!body.notify};
    if(account)await s.join(id,{...player,account});
    else{const secret=token();await s.join(id,{...player,hash:await hash(secret)});setCookie=cookie(id,secret,req);}
    await s.log({name:'join',tournament:id,actor:await actorOf(req,account),ref});
   }
  }else if(body.action==='unreact'){
   // Players remove their own; the host may remove anyone's, joined or not.
   save=false;
   const target=host&&typeof body.participant==='string'&&isUuid(body.participant)?body.participant:(await identify(row,identity))?.id;
   if(!target)return response({error:'Join with a nickname first.'},403);
   await s.unreact(id,String(body.match),target);
  }else if(['vote','predict','notify','profile','react'].includes(body.action)){
   save=false;
   const me=await identify(row,identity);if(!me)return response({error:'Join with a nickname first.'},403);
   if(body.action==='vote'){
    const m=t.matches.find(x=>x.id===String(body.match));
    if(t.status!=='active'||t.mode!=='group'||!m||!ready(m)||![m.a,m.b].includes(body.entry))fail('Voting is closed or this entry is not in the matchup.');
    await s.vote(id,m.id,me.id,String(body.entry));
   }else if(body.action==='predict'){
    if(!predictionsOpen(t))fail('Predictions are closed for this bracket.');
    await s.patchParticipant(me.id,{picks:validatePicks(t,body.picks)});
   }else if(body.action==='react'){
    const m=t.matches.find(x=>x.id===String(body.match));
    if(t.mode!=='group'||!m||m.bye||!m.a||!m.b)fail('This matchup is not open for reactions.');
    if(!REACTIONS.some(r=>r.id===body.kind))fail('Choose a reaction.');
    const note=typeof body.note==='string'&&body.note.trim()?body.note.replace(/\s+/g,' ').trim():null;
    if(note&&note.length>80)fail('Keep comments to 80 characters.');
    if(note&&row.visibility==='public'&&!(aiReady()&&await fitNote(note)))fail(aiReady()?'That comment can’t be posted on a public bracket.':'Comments are off for this public bracket.');
    await s.react(id,m.id,me.id,body.kind,note);
   }else if(body.action==='notify'){
    if(!me.account)fail('Sign in to get round emails.');
    await s.patchParticipant(me.id,{notify:!!body.on});
   }else{
    if(me.profile)return response({ok:true,profile:me.profile});
    const mine=await s.votesOf(id,me.id),recap=recapOf(t,mine);
    if(recap.voted<3)fail('Vote in a few more matchups first.');
    const name=(entry:string|null)=>t.entries.find(e=>e.id===entry)?.name;
    const profile=await tasteProfile({bracket:t.title,agreedWithGroup:`${recap.withGroup} of ${recap.voted}`,picks:t.matches.filter(m=>mine[m.id]&&m.closed).map(m=>({picked:name(mine[m.id]),over:name(mine[m.id]===m.a?m.b:m.a),groupChose:name(m.winner)}))});
    if(!profile)fail('The taste profile is not available right now.');
    await s.patchParticipant(me.id,{profile});result={ok:true,profile};
   }
  }else if(body.action==='recap'){
   if(t.status!=='complete'||t.recap||!aiReady())return response({ok:true,recap:t.recap||null});
   const name=(entry:string|null)=>t.entries.find(e=>e.id===entry)?.name;
   const text=await announce({title:t.title,contenders:t.entries.length,champion:championOf(t)?.name,results:t.matches.filter(m=>m.closed&&!m.bye).map(m=>({round:roundName(m.round,roundCount(t)),winner:name(m.winner),loser:name(m.winner===m.a?m.b:m.a),votes:m.counts?`${m.counts[m.winner!]}-${m.counts[m.winner===m.a?m.b!:m.a!]}`:undefined,notes:verdicts(t,m)}))});
   if(!text)return response({ok:true,recap:null});
   t.recap=text;result={ok:true,recap:text};
  }else fail('Unknown action.');

  if(!save||await s.save(row)){
   if(body.action==='close'||body.action==='closeRound')announceProgress(row,roundBefore);
   if(t.status!==statusBefore){const name=t.status==='complete'?'complete':'start',actor=await actorOf(req,account);after(()=>s.log({name,tournament:id,actor,ref:t.ref,meta:{mode:t.mode,entries:t.entries.length}}));}
   return response(result,200,setCookie);
  }
 }
 return response({error:'Someone else just updated this bracket. Please try again.'},409);
 }catch(e){const message=e instanceof Error?e.message:'Unable to save.';if(e instanceof DbError||/is not set/.test(message)){console.error(e);return response({error:'Unable to save. Please try again.'},500);}return response({error:message},400)}}
