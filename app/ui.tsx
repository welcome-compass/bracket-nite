'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {SignIn} from '@/components/sign-in';
import {Predict} from '@/components/predict';
import {Reveal,type Revealed} from '@/components/reveal';
import {Picture,PictureCredit,PicturesPanel} from '@/components/pictures';
import {Reactions} from '@/components/reactions';
import {Archive,Award,Check,CheckCircle2,ChevronDown,ChevronUp,Circle,Clock,Copy,Download,Eye,Film,Flag,Globe,LayoutGrid,List,LoaderCircle,Mail,Plus,Share2,Shuffle,Sparkles,Trash2,Trophy,Users,X} from 'lucide-react';
import {api,referrer,savedDraft,shareImage,shareLink,timeLeft,track} from '@/lib/client';
import {featured,fieldOf,listed,sourcesOf,starters,type Source} from '@/lib/starters';
import type {BracketView} from '@/lib/brackets';
import type {Listed} from '@/lib/store';

const modes = [
  {id:'group', name:'Vote together', sub:'Everyone votes on every matchup, from anywhere.', icon:Users},
  {id:'personal', name:'Make your picks', sub:'You choose every winner. Share the link and others can follow along.', icon:Trophy},
];
const roundLengths=[{hours:0,label:'I’ll close each matchup myself'},{hours:12,label:'Every 12 hours'},{hours:24,label:'Every day'},{hours:48,label:'Every 2 days'},{hours:72,label:'Every 3 days'},{hours:168,label:'Every week'}];
// Older brackets may still use the retired 'host' mode, which plays like 'personal'.
const modeName=(mode:string)=>modes.find(m=>m.id===(mode==='host'?'personal':mode))?.name;
type Bracket=BracketView;
type ViewMatch=Bracket['matches'][number];
type Home={user:{name:string}|null;brackets:Listed[];joined:Listed[];ai:boolean};
type Draft={title:string;entries:string;mode:string;watch:boolean;seeded:boolean;predictions:boolean;roundHours:number;visibility:string;starter?:string};
const blank:Draft={title:'',entries:'',mode:'group',watch:false,seeded:false,predictions:false,roundHours:0,visibility:'unlisted'};

function shuffled<T,>(array:T[]) {
  const result = [...array];
  for (let i=result.length-1;i>0;i--) {const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
function isReady(match:{a:string|null;b:string|null;closed:boolean}) {return !!(match.a && match.b && !match.closed);}
function roundName(round:number, numberOfRounds:number) {
  if (round===numberOfRounds-1) return 'The final';
  if (round===numberOfRounds-2) return 'Semifinals';
  if (round===numberOfRounds-3) return 'Quarterfinals';
  return round===0?'Opening round':'Round '+(round+1);
}
const votes=(n:number)=>`${n} ${n===1?'vote':'votes'}`;
/** Credits the published rankings a starter list was drawn from. */
function Credit({sources}:{sources:Source[]|null}){
  if(!sources)return null;
  return <p className="credit">Based on rankings from {sources.map((s,i)=><span key={s.url}>{i>0&&(i===sources.length-1?' and ':', ')}<a href={s.url} target="_blank" rel="noreferrer">{s.name}{s.list?', '+s.list:''}</a></span>)}. Bracket Nite is not affiliated with {sources.length>1?'them':'it'}.</p>;
}

/** Deleting asks twice, in place, because it cannot be undone. */
function DeleteBracket({busy,played,onDelete}:{busy:boolean;played:boolean;onDelete:()=>void}){
  const [sure,setSure]=useState(false);
  return sure?<><span>{played?'Delete this bracket with its players, votes and comments? Shared links will stop working.':'Delete this bracket for good?'}</span><button type="button" className="text-button danger-text" disabled={busy} onClick={onDelete}>Yes, delete it</button><button type="button" className="text-button" onClick={()=>setSure(false)}>Keep it</button></>
    :<button type="button" className="text-button danger-text" disabled={busy} onClick={()=>setSure(true)}><Trash2 size={15}/> Delete bracket</button>;
}

export default function App({view,slug}:{view:'home'|'create'|'bracket';slug?:string}) {
  const router=useRouter();
  const [home,setHome]=useState<Home|null>(null);
  const [bracket,setBracket]=useState<Bracket|null>(null);
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [notice,setNotice]=useState('');
  const [draft,setDraft]=useState<Draft>(blank), [topic,setTopic]=useState(''), [size,setSize]=useState(16), [drafting,setDrafting]=useState(false);
  const [nick,setNick]=useState(''), [wantsEmail,setWantsEmail]=useState(true), [overview,setOverview]=useState(false), [round,setRound]=useState(0);
  const [focusId,setFocusId]=useState<string|null>(null), [edit,setEdit]=useState(false), [entryDraft,setEntryDraft]=useState('');
  const [signingIn,setSigningIn]=useState(false), [calling,setCalling]=useState(false), [reveal,setReveal]=useState<Revealed[]>([]);
  const [board,setBoard]=useState<{id:string;name:string;score:number}[]|null>(null), [now,setNow]=useState(()=>Date.now());
  const joining=useRef(false), loaded=useRef(false), seen=useRef<Bracket|null>(null), asked=useRef(false);
  const noticeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const count=draft.entries.split('\n').filter(s=>s.trim()).length;
  const patch=(change:Partial<Draft>)=>setDraft(current=>{const next={...current,...change};savedDraft(JSON.stringify(next));return next;});

  const say=useCallback((message:string)=>{
    setNotice(message);
    if(noticeTimer.current)clearTimeout(noticeTimer.current);
    noticeTimer.current=setTimeout(()=>setNotice(''),7000);
  },[]);
  const loadHome=useCallback(async()=>{
    try {setHome(await api<Home>());} catch (e) {setError((e as Error).message);}
  },[]);
  const load=useCallback(async()=>{
    if(!slug)return;
    try {
      const data=await api<Bracket>(undefined,'?id='+encodeURIComponent(slug));
      if (!loaded.current) {
        const first=data.matches.find(isReady) || data.matches.find(m=>!m.closed) || data.matches.at(-1);
        setRound(data.status==='draft'?0:first?.round||0);setFocusId(first?.id||null);loaded.current=true;
        if(!data.host&&!referrer()){referrer(data.id);track('ref_visit',data.id);}
      }
      // A matchup that closed while this page was open gets its reveal.
      const before=seen.current;
      if(before&&data.mode==='group'){
        const fresh=data.matches.filter(m=>m.closed&&!m.bye&&before.matches.find(x=>x.id===m.id&&!x.closed));
        if(fresh.length)setReveal(fresh);
      }
      seen.current=data;setBracket(data);
    } catch (e) {setError((e as Error).message);}
  },[slug]);

  useEffect(()=>{
    void loadHome();
    if(view==='bracket')void load();
    if(view==='create'){
      const params=new URLSearchParams(location.search),starter=starters.find(s=>s.id===params.get('starter')),about=params.get('topic');
      if(starter)setDraft({...blank,title:starter.title,entries:fieldOf(starter,Number(params.get('size'))).join('\n'),watch:starter.watch,seeded:true,starter:starter.id});
      else if(about){setTopic(about);setDraft(blank);}
      else{try{const saved=savedDraft();if(saved)setDraft({...blank,...JSON.parse(saved)});}catch{/* start blank */}}
    }
    return ()=>{if(noticeTimer.current)clearTimeout(noticeTimer.current);};
  },[view,load,loadHome]);
  // Open votes refresh quickly so the room feels live; everything else can idle.
  const live=bracket?.status==='active'&&bracket.mode==='group';
  const every=live?(bracket.participantCount>200?15000:5000):12000;
  useEffect(()=>{
    if(!bracket||bracket.status==='draft')return;
    const timer=setInterval(()=>{setNow(Date.now());if(!document.hidden&&!busy&&!calling&&!reveal.length)void load();},every);
    return ()=>clearInterval(timer);
  },[bracket?.id,bracket?.status,busy,calling,reveal.length,every,load]);
  // The first visitor after the final gets the announcer's recap written.
  useEffect(()=>{
    if(!bracket||bracket.status!=='complete'||bracket.recap||!bracket.ai||asked.current)return;
    asked.current=true;
    void api({action:'recap',id:bracket.id}).then(()=>load()).catch(()=>{});
  },[bracket,load]);
  useEffect(()=>{
    if(!bracket?.predictions||bracket.status==='draft')return;
    void api<{board:typeof board}>(undefined,'?id='+bracket.id+'&board=1').then(d=>setBoard(d.board)).catch(()=>{});
  },[bracket?.id,bracket?.predictions,bracket?.status,bracket?.revision]);

  async function run(fn:()=>Promise<void>) {
    setBusy(true);setError('');
    try{await fn();return true;}catch(e){setError((e as Error).message);return false;}finally{setBusy(false);}
  }
  async function action(action:string, extra:Record<string,unknown>={}) {
    if(!bracket)return false;
    return run(async()=>{
      await api({action,id:bracket.id,ref:referrer(),...extra});
      await load();
    });
  }
  function signedIn() {
    setSigningIn(false);
    void loadHome();
    // Someone who signed in from the join form takes their seat straight away.
    if(joining.current&&bracket&&nick.trim()){joining.current=false;void action('join',{name:nick,notify:wantsEmail});}
    else void load();
  }
  async function signOut() {
    await run(async()=>{
      const response=await fetch('/api/auth/logout',{method:'POST'});
      if(!response.ok)throw new Error('Could not sign out. Please try again.');
      await loadHome();await load();
    });
  }
  async function suggest(input:{topic?:string;paste?:string}) {
    setDrafting(true);setError('');
    try{
      const response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,count:size})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'We couldn’t draft that one.');
      patch({title:draft.title||data.title,entries:data.entries.join('\n'),seeded:true});
    }catch(e){setError((e as Error).message);}finally{setDrafting(false);}
  }
  const autoDrafted=useRef(false);
  useEffect(()=>{
    if(view==='create'&&home?.ai&&topic&&!draft.entries&&!autoDrafted.current&&new URLSearchParams(location.search).has('topic')){autoDrafted.current=true;void suggest({topic});}
  },[view,home?.ai,topic]);

  const names:Record<string,string>=Object.fromEntries((bracket?.entries||[]).map(e=>[e.id,e.name]));
  const entryOf=(id:string|null)=>bracket?.entries.find(e=>e.id===id);
  const tags:Record<string,string|undefined>=Object.fromEntries((bracket?.entries||[]).map(e=>[e.id,e.tag]));
  const rounds=bracket?Array.from(new Set(bracket.matches.map(m=>m.round))):[];
  const matchesThisRound=bracket?.matches.filter(m=>m.round===round)||[];
  const focused=matchesThisRound.find(m=>m.id===focusId)||matchesThisRound.find(isReady)||matchesThisRound[0];
  const onDeck=bracket?.matches.find(m=>isReady(m)&&m.id!==focused?.id);
  const advanced=bracket?.matches.filter(m=>m.closed&&!m.bye).slice().reverse().slice(0,3)||[];
  const completed=bracket?.matches.filter(m=>m.closed&&!m.bye).length||0;
  const total=(bracket?.entries.length||1)-1;
  const champion=bracket?.status==='complete'?names[bracket.matches.at(-1)!.winner!]:null;
  const group=bracket?.mode==='group';
  const liveRound=bracket?.matches.find(m=>!m.closed)?.round;
  const waiting=bracket?.me&&group&&bracket.status==='active'?bracket.matches.filter(m=>isReady(m)&&!m.myVote):[];
  const url=bracket?location.origin+bracket.path:'';

  function deleteBracket() {
    if(!bracket)return;
    void run(async()=>{await api({action:'delete',id:bracket.id});router.push('/');});
  }
  function chooseRound(value:number) {setRound(value);setFocusId(null);setOverview(false);}
  function changeFocus(id:string) {setFocusId(id);setOverview(false);}
  function copyBracket(mode:'personal'|'group') {
    if(!bracket)return;
    if(!home?.user){setSigningIn(true);return;}
    void run(async()=>{const data=await api<{path:string}>({action:'copy',id:bracket.id,mode,ref:referrer()});router.push(data.path);});
  }
  function shareText() {
    if(!bracket)return '';
    const open=bracket.matches.find(isReady);
    if(champion)return `${champion} won “${bracket.title}”. Did the right one win?`;
    if(group&&open)return `Settle this: ${names[open.a!]} or ${names[open.b!]}? Vote in “${bracket.title}”.`;
    return group?`Vote in “${bracket.title}”.`:`My picks for “${bracket.title}”. Make your own.`;
  }
  async function share() {
    if(!bracket)return;
    const result=await shareLink({title:bracket.title,text:shareText(),url});
    if(result==='copied')say('Link copied. Paste it anywhere.');
    if(result==='failed')say('Copy this link: '+url);
    if(result!=='cancelled')track('share',bracket.id,result);
  }
  async function card(kind:'champion'|'bracket'|'recap') {
    if(!bracket)return;
    await run(async()=>{
      const result=await shareImage(`${bracket.path}/card?kind=${kind}${kind==='recap'?'&p='+bracket.me!.id:''}`,`bracket-nite-${kind}.png`,`${shareText()} ${url}`);
      if(result==='saved')say('Image saved. Share it anywhere.');
      if(result!=='cancelled')track('card',bracket.id,kind);
    });
  }
  function closeControls(match:ViewMatch) {
    if(!bracket?.host||!isReady(match)||bracket.status!=='active')return null;
    return <details className="host-close"><summary>{group?'Close voting':'Choose the winner'}</summary>
      <div className="host-options"><p>{group?'Most votes wins. Choose the deciding entry for a tie or an empty vote.':'Choose the entry that advances. This result is final.'}</p>
      {[match.a!,match.b!].map(id=><button className="secondary" disabled={busy} key={id} onClick={()=>action('close',{match:match.id,winner:id})}>{names[id]}</button>)}</div>
    </details>;
  }
  function compactMatch(match:ViewMatch) {
    if(!bracket)return null;
    return <article key={match.id} className={'mini-match '+(match.closed?'decided':'')}>
      <div className="mini-meta"><span>{match.bye?'Opening-round bye':'Match '+(match.index+1)}</span><span>{match.verdicts[0]||(match.closed?'Decided':isReady(match)?(match.myVote?'You voted':'Ready'):'Coming up')}</span></div>
      {[match.a,match.b].map((id,i)=><div key={i} className={'mini-contender '+(id&&match.winner===id?'mini-winner':'')}>
        <span className="mini-name"><Picture entry={entryOf(id)} className="mini-picture"/>{id?names[id]:match.bye?'Free pass':'Awaiting winner'}</span>
        {id&&match.closed&&<span className="mini-score">{match.winner===id&&<Check size={13} aria-label="Winner"/>}{group&&!match.bye?match.counts?.[id]||0:null}</span>}
      </div>)}
      {bracket.status!=='draft'&&!match.bye&&<button className="mini-open" onClick={()=>{setRound(match.round);changeFocus(match.id);}}>View matchup</button>}
    </article>;
  }
  function scorecard(match:ViewMatch) {
    if(!bracket)return null;
    const canPlay=bracket.status==='active'&&isReady(match);
    const canVote=canPlay&&group&&!!bracket.participant;
    return <article className={'scorecard '+(match.closed?'scorecard-closed':'')}>
      <div className="scorecard-bar"><span>{roundName(match.round,rounds.length)} · Match {match.index+1}</span><span>{match.bye?'Free pass':match.closed?(match.verdicts[0]||'Matchup decided'):canPlay?(group?`Voting open · ${votes(match.voters||0)} in`:'Ready to play'):'Coming up'}</span></div>
      <div className="contenders">
        {[match.a,match.b].map((id,i)=>{
          const winner=!!id&&match.winner===id,selected=!!id&&match.myVote===id;
          const content=<><span className="choice-top"><span className="seed-chip">{id?bracket.order.indexOf(id)+1:'—'}</span><span className="choice-context">{winner?'Winner':id&&bracket.watch&&bracket.entries.find(e=>e.id===id)?.watched?'Watched':id?tags[id]||'Contender':'Next round'}</span></span>
            <Picture entry={entryOf(id)} className="choice-picture"/>
            <span className="film-title">{id?names[id]:match.bye?'Free pass':'Awaiting winner'}</span>
            <span className="choice-bottom">{winner?<Trophy size={16}/>:selected?<CheckCircle2 size={16}/>:canVote?<Circle size={16}/>:null}<span>{match.closed?(winner?'Advancing':match.bye?'':'Out of the running'):selected?'Your pick':canVote?'Pick this entry':canPlay&&group?'Waiting for votes':canPlay?'Ready for a decision':'Earlier matchups decide this entry'}</span>
            {match.closed&&id&&group&&!match.bye&&<span className="vote-count">{votes(match.counts?.[id]||0)}</span>}</span></>;
          return canVote&&id?<button key={i} type="button" disabled={busy} className={'choice '+(selected?'picked':'')} aria-label={'Vote for '+names[id]} aria-pressed={selected} onClick={()=>action('vote',{match:match.id,entry:id})}>{content}</button>:<div key={i} className={'choice '+(winner?'won':'')+(selected?' picked':'')+(!id?' empty-choice':'')}>{content}</div>;
        })}
        <span className="versus" aria-hidden="true">vs.</span>
      </div>
      <div className="vote-strip" aria-live="polite">{match.closed?<Award size={17}/>:match.myVote?<CheckCircle2 size={17}/>:<Flag size={17}/>}<span>{match.bye?names[match.winner!]+' advances with an opening-round bye.':match.closed?names[match.winner!]+' advances.'+(match.verdicts.length?' '+match.verdicts.join(' · ')+'.':''):match.myVote?'Your pick is in. You can change it until voting closes.':canVote?'Which one gets your vote?':canPlay&&group?'Join the vote below. Totals stay private until voting closes.':canPlay?bracket.host?'Choose the winner when you’re ready.':'The host will choose who advances.':'This matchup opens when both entries have advanced.'}</span></div>
      {group&&!match.bye&&match.a&&match.b&&<Reactions key={match.id} match={match} me={bracket.participant?.id||null} host={bracket.host} joinable={bracket.status==='active'} notesAllowed={bracket.notesAllowed} busy={busy} react={(kind,note)=>void action('react',{match:match.id,kind,note})} remove={participant=>void action('unreact',{match:match.id,participant})}/>}
      <PictureCredit entries={[entryOf(match.a),entryOf(match.b)]}/>
      {canPlay&&bracket.host&&<div className="host-row"><span>You’re the host. Decisions are final once a matchup closes.</span>{closeControls(match)}</div>}
    </article>;
  }
  const savedList=(list:Listed[],joined=false)=><div className="saved-grid">{list.map(saved=><a className={'saved-card '+(saved.status==='complete'?'saved-complete':'')} key={saved.id} href={'/b/'+(saved.slug||saved.id)} onClick={e=>{e.preventDefault();router.push('/b/'+(saved.slug||saved.id));}}><span className="saved-icon">{saved.status==='complete'?<Trophy/>:<Flag/>}</span><div className="saved-body"><h3>{saved.title}</h3><p>{saved.entries} entries · {joined?'Playing':modeName(saved.mode)}</p></div><span className={'status '+saved.status}>{saved.status==='draft'?'Setting up':saved.status==='complete'?'Champion crowned':'In play'}</span></a>)}</div>;
  const startTopic=(e:React.FormEvent)=>{e.preventDefault();router.push('/new'+(topic.trim()?'?topic='+encodeURIComponent(topic.trim()):''));};

  return <div className="app">
    <header className="header"><div className="header-inner"><a className="brand" href="/" onClick={event=>{event.preventDefault();router.push('/');}}><Flag size={21} aria-hidden="true"/><span>Bracket Nite</span></a>
      <nav aria-label="Main navigation"><a className="nav-button" href="/brackets">Browse</a>{view!=='home'&&<button className="nav-button" onClick={()=>router.push('/')}>My brackets</button>}{home?.user?<div className="account"><span className="avatar" aria-hidden="true">{home.user.name[0]}</span><span className="account-name">{home.user.name}</span><button type="button" className="signout" disabled={busy} onClick={signOut}>Sign out</button></div>:<button type="button" className="nav-button" onClick={()=>setSigningIn(true)}>Sign in</button>}</nav></div></header>
    {error&&<div role="alert" className="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={()=>setError('')}><X size={18}/></button></div>}
    {notice&&<div role="status" className="toast">{notice}</div>}

    {view==='home'&&<main className="home">
      <section className="home-intro"><div><p className="eyebrow">Settle it with a bracket</p><h1>{home?.brackets.length?'Back to the table.':<>Make a night<br/>of it.</>}</h1><p className="lead">A few favorites. A few strong opinions.<br/>One champion worth talking about.</p>
        {home?.ai?<form className="topic-form" onSubmit={startTopic}><label className="sr-only" htmlFor="topic">What should the bracket be about?</label><input id="topic" value={topic} maxLength={120} placeholder="Best 90s sitcoms, pizza toppings, anything" onChange={e=>setTopic(e.target.value)}/><button className="primary"><Sparkles size={17}/> Build my bracket</button></form>:<button className="primary" onClick={()=>router.push('/new')}><Plus size={17}/> Create a bracket</button>}
        <p className="intro-note">{home?.ai?'Name a topic and we’ll draft the contenders. Or ':'Movies, music, or anything with a favorite. Or '}<a className="inline-link" href="/new" onClick={e=>{e.preventDefault();savedDraft('');router.push('/new');}}>{home?.ai?'start with your own list':'bring your own list'}</a>.</p></div>
      <div className="sample-scorecard" aria-label="Sample holiday movie scorecard"><div className="sample-bar"><span>Holiday movie cup</span><span>Quarterfinals</span></div><div className="sample-opponents"><div><span className="seed-chip">1</span><strong>Home<br/>Alone</strong><span className="sample-caption">The family classic</span></div><span className="sample-vs">vs.</span><div><span className="seed-chip">4</span><strong>Elf</strong><span className="sample-caption">The crowd favorite</span></div></div><div className="sample-bottom"><Trophy size={18}/><span>A champion is a few good debates away.</span></div></div></section>

      <section className="your-brackets"><div className="section-heading"><div><p className="eyebrow">Saved seats</p><h2>Your brackets</h2></div><span className="secondary-text">Pick up where you left off.</span></div>
      {!home?<p className="secondary-text">{error?'Your brackets could not be loaded.':'Loading your brackets…'}</p>:home.brackets.some(b=>!b.archived)?savedList(home.brackets.filter(b=>!b.archived)):<div className="empty-state"><Flag size={27}/><div><h3>Your table is open.</h3><p>{home.user?'Create a bracket to start your first tournament.':'Sign in to save a bracket. Joining someone else’s? Open their invitation link and sign in there.'}</p></div><button className="secondary" onClick={()=>router.push('/new')}>Make a bracket</button></div>}
      {!!home?.brackets.some(b=>b.archived)&&<details className="archived-list"><summary>Archived ({home.brackets.filter(b=>b.archived).length})</summary>{savedList(home.brackets.filter(b=>b.archived))}</details>}
      {!!home?.joined.length&&<><div className="section-heading joined-heading"><h2>Brackets you’re playing in</h2></div>{savedList(home.joined,true)}</>}
      </section>
      <section className="starter-section"><div className="section-heading"><div><p className="eyebrow">Choose your game</p><h2>Bring a list. Or borrow ours.</h2></div><a className="text-button" href="/lists">See every list</a></div><div className="starter-grid">
      {featured.map(id=>starters.find(s=>s.id===id)!).map(starter=><button className="starter" key={starter.id} onClick={()=>router.push('/new?starter='+starter.id)}><div className="starter-head">{starter.watch?<Film size={23}/>:<Trophy size={23}/>}<span>{fieldOf(starter).length} entries</span></div><h3>{starter.title}</h3><p>{starter.blurb}{starter.sources&&<span className="starter-sources">Ranked by {listed(starter.sources.map(s=>s.name))}.</span>}</p><span className="starter-action">Use this list</span></button>)}
      <button className="starter starter-blank" onClick={()=>{savedDraft('');router.push('/new');}}><div className="starter-head"><Plus size={23}/><span>2–64 entries</span></div><h3>A cup of your own</h3><p>Snacks, sports, or the greatest anything of all time.</p><span className="starter-action">Start from scratch</span></button>
      </div></section>
    </main>}

    {view==='create'&&<main className="create-page"><button className="back" onClick={()=>router.push('/')}>Back to my brackets</button><p className="eyebrow">Set the table</p><h1>Build your bracket.</h1><p className="lead">Start with the contenders. We’ll help with the matchups. <a href="/lists">Or borrow a ready-made list.</a></p>
      <form onSubmit={event=>{event.preventDefault();void run(async()=>{const result=await api<{path:string}>({action:'create',...draft,entries:draft.entries.split('\n').map(s=>s.trim()).filter(Boolean),ref:referrer()});savedDraft('');router.push(result.path);});}}>
      {home?.ai&&<section className="form-panel ai-panel"><div className="panel-label"><Sparkles size={17}/> Start from a topic</div><div className="form-content"><div className="ai-row"><label className="field">What’s it about?<input value={topic} maxLength={120} placeholder="Best 90s sitcoms" onChange={e=>setTopic(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(topic.trim())void suggest({topic});}}}/></label><label className="field">Contenders<select value={size} onChange={e=>setSize(Number(e.target.value))}>{[4,8,16,32].map(n=><option key={n} value={n}>{n}</option>)}</select></label><button type="button" className="secondary" disabled={drafting||!topic.trim()} onClick={()=>suggest({topic})}>{drafting?<LoaderCircle className="spin" size={17}/>:<Sparkles size={17}/>} {draft.entries?'Draft again':'Draft the field'}</button></div><p className="help">We’ll suggest a ranked list. Edit anything before you start.</p></div></section>}
      <section className="form-panel"><div className="panel-label"><Flag size={17}/> The tournament</div><div className="form-content"><label className="field">Bracket name<input required maxLength={100} placeholder="The holiday movie cup" value={draft.title} onChange={e=>patch({title:e.target.value})}/></label>
        <fieldset><legend>How are we playing?</legend><div className="mode-options">{modes.map(item=><label key={item.id} className={'mode-option '+(draft.mode===item.id?'chosen':'')}><input type="radio" name="mode" value={item.id} checked={draft.mode===item.id} onChange={()=>patch({mode:item.id})}/><item.icon size={21}/><strong>{item.name}</strong><span>{item.sub}</span></label>)}</div></fieldset>
        <div className="field-top"><label htmlFor="entries">The contenders</label><span>{count} / 64 entries</span></div><p id="entries-help" className="help">One entry per line. Type them in or paste your whole list.</p><textarea id="entries" aria-describedby="entries-help" required rows={9} value={draft.entries} onChange={e=>patch({entries:e.target.value})} placeholder={'Home Alone\nElf\nThe Muppet Christmas Carol'}/>
        <Credit sources={sourcesOf(draft.starter)}/>
        {home?.ai&&draft.entries.trim()&&<button type="button" className="text-button" disabled={drafting} onClick={()=>suggest({paste:draft.entries})}><Sparkles size={15}/> Tidy and rank this list</button>}
        <div className="options">
          <label className="checkbox"><input type="checkbox" checked={draft.seeded} onChange={e=>patch({seeded:e.target.checked})}/><span>Seed in list order <small>The top of the list is the favorite, so 1 meets the lowest seed and upsets get called out. Otherwise the draw is random.</small></span></label>
          {draft.mode==='group'&&<><label className="checkbox"><input type="checkbox" checked={draft.predictions} onChange={e=>patch({predictions:e.target.checked})}/><span>Predictions <small>Players call the whole bracket before the first result, then compete on a leaderboard.</small></span></label>
          <label className="field">Close each round<select value={draft.roundHours} onChange={e=>patch({roundHours:Number(e.target.value)})}>{roundLengths.map(r=><option key={r.hours} value={r.hours}>{r.label}</option>)}</select></label></>}
          <label className="checkbox"><input type="checkbox" checked={draft.watch} onChange={e=>patch({watch:e.target.checked})}/><span>Keep a watched checklist</span></label>
          <fieldset className="visibility"><legend>Who can find it?</legend>{[{id:'unlisted',name:'Unlisted',sub:'Only people with the link.'},{id:'public',name:'Public',sub:'Listed on Bracket Nite and findable on Google. Good for large audiences.'}].map(v=><label key={v.id} className="checkbox"><input type="radio" name="visibility" checked={draft.visibility===v.id} onChange={()=>patch({visibility:v.id})}/><span>{v.name} <small>{v.sub}</small></span></label>)}</fieldset>
        </div>
      </div></section>
      {!home?.user?<div className="signin-panel"><p>Sign in to save your bracket and keep the host controls. Your list will be waiting.</p><button type="button" className="primary" onClick={()=>setSigningIn(true)}>Sign in with email</button></div>:<div className="submit-row"><p className="help">You’ll review the opening matchups before starting.</p><button disabled={busy||count<2||count>64} className="primary" type="submit">{busy&&<LoaderCircle className="spin" size={17}/>} Arrange matchups</button></div>}
      </form>
    </main>}

    {view==='bracket'&&!bracket&&<main className="loading-page"><button className="back" onClick={()=>router.push('/')}>Back to my brackets</button>{!error&&<p className="lead">Loading your bracket…</p>}</main>}
    {view==='bracket'&&bracket&&<main className="tournament">
      <div className="tournament-top"><button className="back" onClick={()=>router.push('/')}>My brackets / {bracket.status==='draft'?'Setup':'Tournament'}</button>{bracket.status!=='draft'&&<div className="toolbar"><button className="primary" onClick={share}><Share2 size={16}/> {group&&bracket.status==='active'?'Invite voters':'Share'}</button><button className="secondary" disabled={busy} onClick={()=>copyBracket('personal')}><Copy size={16}/> Make my own picks</button></div>}</div>
      <div className="tournament-heading"><div><p className="eyebrow">{bracket.mode==='personal'?'Your personal tournament':'The tournament table'}</p><h1>{bracket.title}</h1><div className="meta"><span>{bracket.entries.length} contenders</span><span>{modeName(bracket.mode)}</span>{group&&<span><Users size={15}/> {bracket.participantCount} joined</span>}{bracket.visibility==='public'&&<span><Globe size={15}/> Public</span>}<span className="identity-label">{bracket.host?'You’re the host':bracket.participant?'Playing as '+bracket.participant.name:'Spectator'}</span></div><Credit sources={sourcesOf(bracket.basedOn)}/></div></div>

      {bracket.status==='draft'?<>
        <section className="setup-panel"><div><h2>Meet your matchups.</h2><p>{bracket.seeded?'Seeded in list order: the favorite meets the lowest seed. Move entries to change their seed, or shuffle for a random draw.':'Shuffle the field or move entries up and down. The lineup locks when you start.'}</p>{bracket.source&&<p>This copy starts fresh with the original opening matchups.</p>}</div><div className="toolbar"><button disabled={busy} className="secondary" onClick={()=>action('setup',{order:shuffled(bracket.order),seeded:false})}><Shuffle size={16}/> Shuffle</button><button className="secondary" disabled={busy} onClick={()=>{setEdit(!edit);setEntryDraft(bracket.entries.map(e=>e.name).join('\n'));}}>{edit?'Cancel editing':'Edit entries'}</button><button disabled={busy} className="primary" onClick={()=>action('start')}>{busy&&<LoaderCircle className="spin" size={17}/>} Start bracket</button></div></section>
        {edit&&<section className="form-panel entry-editor"><div className="form-content"><label className="field">One entry per line<textarea rows={8} value={entryDraft} onChange={e=>setEntryDraft(e.target.value)}/></label><button disabled={busy} className="primary" onClick={async()=>{const success=await action('setup',{entries:entryDraft.split('\n').map(s=>s.trim()).filter(Boolean)});if(success)setEdit(false);}}>Save entries</button></div></section>}
        <div className="setup-grid">{bracket.order.map((id,i)=><div className="order-entry" key={id}><span className="seed-chip">{i+1}</span><span>{names[id]}</span><Picture entry={entryOf(id)} className="mini-picture"/><button className="move-button" aria-label={'Move '+names[id]+' up'} disabled={busy||i===0} onClick={()=>{const order=[...bracket.order];[order[i-1],order[i]]=[order[i],order[i-1]];void action('setup',{order});}}><ChevronUp size={19}/></button><button className="move-button" aria-label={'Move '+names[id]+' down'} disabled={busy||i===bracket.order.length-1} onClick={()=>{const order=[...bracket.order];[order[i+1],order[i]]=[order[i],order[i+1]];void action('setup',{order});}}><ChevronDown size={19}/></button></div>)}</div>
        {!edit&&<PicturesPanel entries={bracket.order.map(id=>entryOf(id)!)} busy={busy} act={extra=>action('pictures',extra)}/>}
        <section className="opening-preview"><div className="section-heading"><h2>Opening-round scorecards</h2><span className="secondary-text">{bracket.matches.filter(m=>m.bye).length?bracket.matches.filter(m=>m.bye).length+' opening-round byes':'An even field'}</span></div><div className="mini-grid">{bracket.matches.filter(m=>m.round===0).map(compactMatch)}</div></section>
        <div className="danger-zone setup-danger"><DeleteBracket busy={busy} played={false} onDelete={deleteBracket}/></div>
      </>:<>
        {bracket.archived&&<div className="archived-note"><span>{bracket.host?'You archived this bracket. It is off your list and the public gallery, but this link still works.':'The host has archived this bracket.'}</span>{bracket.host&&<button className="text-button" disabled={busy} onClick={()=>action('archive',{on:false})}>Restore it</button>}</div>}
        {champion?<section className="champion">{entryOf(bracket.matches.at(-1)!.winner)?.image?<Picture entry={entryOf(bracket.matches.at(-1)!.winner)} className="champion-picture"/>:<div className="champion-medal"><Trophy size={32}/></div>}<div><p className="eyebrow">The champion</p><h2>{champion}</h2><p>{bracket.recap||`${bracket.entries.length} contenders. One last entry standing.`}</p>
          <div className="toolbar champion-actions"><button className="primary" disabled={busy} onClick={()=>card('champion')}><Download size={16}/> Share the champion card</button><button className="secondary" disabled={busy} onClick={()=>card('bracket')}><LayoutGrid size={16}/> Bracket image</button><button className="secondary" onClick={share}><Share2 size={16}/> Share link</button></div></div></section>
        :<div className="tournament-progress"><span>{completed} of {total} matchups decided</span><progress value={completed} max={total} aria-label="Tournament progress"/><span>{bracket.entries.length-completed} contenders still in the running</span>{bracket.roundEnds&&<span className="deadline"><Clock size={15}/> This round closes in {timeLeft(bracket.roundEnds,now)}</span>}</div>}

        {bracket.family&&<section className="family"><p className="eyebrow">Across every group that played this bracket</p><div className="family-row">{bracket.family.map(f=><span key={f.champion}><strong>{f.champion}</strong> won {f.wins} {f.wins===1?'time':'times'}</span>)}</div></section>}
        {bracket.original?.both&&<section className="compare"><div><p className="eyebrow">You against the original</p><h2>You matched on {bracket.original.same} of {bracket.original.both} matchups.</h2><p>{bracket.original.theirChampion?(bracket.original.sameChampion?`You both crowned ${bracket.original.theirChampion}.`:`They crowned ${bracket.original.theirChampion}.${champion?` You crowned ${champion}.`:''}`):'Their bracket is still being decided.'}</p></div><div className="toolbar"><a className="secondary" href={bracket.original.path}>See the original</a><button className="secondary" onClick={share}><Share2 size={16}/> Send yours back</button></div></section>}

        {bracket.host&&<details className="host-panel"><summary>Host controls</summary><div className="host-grid">
          {group&&bracket.status==='active'&&<label className="field">Close each round<select disabled={busy} value={bracket.roundHours||0} onChange={e=>action('settings',{roundHours:Number(e.target.value)})}>{roundLengths.map(r=><option key={r.hours} value={r.hours}>{r.label}</option>)}</select></label>}
          <label className="field">Who can find it?<select disabled={busy} value={bracket.visibility} onChange={e=>action('settings',{visibility:e.target.value})}><option value="unlisted">Unlisted: only people with the link</option><option value="public">Public: listed and findable on Google</option></select></label>
          <label className="checkbox"><input type="checkbox" disabled={busy} checked={!!bracket.hostNotify} onChange={e=>action('settings',{hostNotify:e.target.checked})}/><span>Email me when a round opens or a champion is crowned</span></label>
          {group&&liveRound!==undefined&&<button className="secondary" disabled={busy} onClick={()=>action('closeRound')}>Close {roundName(liveRound,rounds.length).toLowerCase()} now</button>}
          <div className="danger-zone">{!bracket.archived&&<button type="button" className="text-button" disabled={busy} onClick={async()=>{if(await action('archive',{on:true}))say('Archived. It is off your list, and the link still works.');}}><Archive size={15}/> Archive</button>}<DeleteBracket busy={busy} played={true} onDelete={deleteBracket}/></div>
        </div>{group&&bracket.status==='active'&&<p className="help">Closing a round counts the votes for every open matchup. A tie goes to the better seed.</p>}</details>}

        <div className="round-bar" aria-label="Tournament rounds">{rounds.map(value=>{
          const matches=bracket.matches.filter(m=>m.round===value),done=matches.every(m=>m.closed);
          return <button key={value} className={'round-button '+(round===value&&!overview?'current':'')} aria-pressed={round===value&&!overview} onClick={()=>chooseRound(value)}><span className="round-number">{done?<Check size={14}/>:value+1}</span><span>{roundName(value,rounds.length)}</span></button>;
        })}</div>

        {group&&bracket.status==='active'&&!bracket.participant&&<form className="join-panel" onSubmit={event=>{event.preventDefault();if(home?.user)void action('join',{name:nick,notify:wantsEmail});else{joining.current=true;setSigningIn(true);}}}><div><h2>Take your seat.</h2><p>{home?.user?'Pick a nickname to vote. Your votes follow your account to any device.':'Pick a nickname, then sign in with your email. We send a 6-digit code, no password, so everyone gets one vote.'}</p><label className="checkbox join-email"><input type="checkbox" checked={wantsEmail} onChange={e=>setWantsEmail(e.target.checked)}/><span>Email me when a new round opens</span></label></div><label className="sr-only" htmlFor="nickname">Your nickname</label><input id="nickname" value={nick} maxLength={40} required placeholder="Your nickname" autoComplete="nickname" onChange={e=>setNick(e.target.value)}/><button disabled={busy} className="primary">{home?.user?'Join the vote':'Sign in to vote'}</button></form>}
        {bracket.participant&&bracket.me&&bracket.status==='active'&&<div className="rejoin"><span><CheckCircle2 size={16}/> Playing as {bracket.participant.name}. {waiting?.length?`${waiting.length} ${waiting.length===1?'matchup needs':'matchups need'} your vote.`:'You’re all caught up.'}</span>{waiting&&waiting.length>0&&<button className="text-button" onClick={()=>{setRound(waiting[0].round);changeFocus(waiting[0].id);}}>Go to my next vote</button>}{bracket.me.account&&<label className="checkbox"><input type="checkbox" disabled={busy} checked={bracket.me.notify} onChange={e=>action('notify',{on:e.target.checked})}/><span><Mail size={14}/> Round emails</span></label>}</div>}

        {bracket.predictions&&group&&<section className="predictions"><div className="section-heading"><div><p className="eyebrow">Predictions</p><h2>{bracket.predictionsOpen?'Call the whole bracket.':'The prediction board'}</h2></div>{bracket.me?.score&&<span className="secondary-text">You: {bracket.me.score.score} points · {bracket.me.score.right} of {bracket.me.score.decided} right</span>}</div>
          {bracket.predictionsOpen?(!bracket.participant?<p className="help">Join the vote first, then call every matchup before the first result comes in.</p>:calling?<Predict order={bracket.order} seeded={!!bracket.seeded} names={names} initial={bracket.me?.picks||null} busy={busy} roundName={roundName} onSave={async picks=>{if(await action('predict',{picks})){setCalling(false);say('Your calls are locked in.');}}}/>:<div className="predict-cta"><p>{bracket.me?.picks?'Your calls are in. You can change them until the first matchup closes.':'Pick a winner for every matchup before the first result. Later rounds are worth more.'}</p><button className="primary" onClick={()=>setCalling(true)}>{bracket.me?.picks?'Change my calls':'Make my calls'}</button></div>)
          :board&&board.length?<ol className="board">{board.map((row,i)=><li key={row.id} className={row.id===bracket.participant?.id?'board-me':''}><span className="seed-chip">{i+1}</span><span>{row.name}</span><strong>{row.score}</strong></li>)}</ol>:<p className="help">Nobody called this bracket before the first result.</p>}
        </section>}

        <div className="section-heading matchup-heading"><h2>{overview?'The tournament board':roundName(round,rounds.length)}</h2><button className="secondary view-toggle" aria-pressed={overview} onClick={()=>setOverview(!overview)}>{overview?<List size={16}/>:<LayoutGrid size={16}/>} {overview?'Matchups':'Full bracket'}</button></div>
        {overview?<div className="bracket-scroll" tabIndex={0} role="region" aria-label="Full bracket. Scroll horizontally to see later rounds."><div className="bracket-board">{rounds.map(value=><section className="bracket-column" key={value}><h3>{roundName(value,rounds.length)}</h3><div className="column-matches">{bracket.matches.filter(m=>m.round===value).map(compactMatch)}</div></section>)}<section className="bracket-column champion-column"><h3>Champion</h3><div className={'champion-slot '+(champion?'crowned':'')}><Trophy size={27}/><strong>{champion||'Bragging rights.'}</strong><span>{champion?'The last entry standing.':'Reserved for the last entry standing.'}</span></div></section></div></div>:focused?<>
          <div className="matchup-layout"><section><div className="matchup-context"><span>{bracket.watch&&isReady(focused)?'Tonight’s matchup':focused.closed?'The result':'The scorecard'}</span><span>Match {focused.index+1} of {matchesThisRound.length}</span></div>{scorecard(focused)}<div className="match-pagination"><button className="text-button" disabled={matchesThisRound.indexOf(focused)===0} onClick={()=>changeFocus(matchesThisRound[matchesThisRound.indexOf(focused)-1].id)}>Previous matchup</button><button className="text-button" disabled={matchesThisRound.indexOf(focused)===matchesThisRound.length-1} onClick={()=>changeFocus(matchesThisRound[matchesThisRound.indexOf(focused)+1].id)}>Next matchup</button></div></section>
          <aside className="match-sidebar"><section className="on-deck"><p className="eyebrow">On deck</p>{onDeck?<><h3>{names[onDeck.a!]}<span>versus</span>{names[onDeck.b!]}</h3><p>{roundName(onDeck.round,rounds.length)} · Match {onDeck.index+1}</p><button className="text-button" onClick={()=>{setRound(onDeck.round);changeFocus(onDeck.id);}}>View this matchup</button></>:<><h3>{champion?'A cup well played.':'The next round is taking shape.'}</h3><p>{champion?'Share the result or make a copy for your own picks.':'Winners will appear as each matchup closes.'}</p></>}</section><section className="advancing-list"><h3><Award size={17}/> Already through</h3>{advanced.length?advanced.map(match=><div key={match.id} className="advancing-entry"><span>{names[match.winner!]}</span><span>{group?votes(match.counts?.[match.winner!]||0):<Check size={14}/>}</span></div>):<p className="help">The first winner gets this spot.</p>}</section></aside></div>
          {matchesThisRound.length>1&&<section className="round-summary"><h3>This round’s scorecards</h3><div className="mini-grid">{matchesThisRound.map(compactMatch)}</div></section>}
        </>:null}

        {bracket.me?.recap&&bracket.me.recap.voted>0&&<section className="my-card"><div className="section-heading"><div><p className="eyebrow">Your scorecard</p><h2>{bracket.me.profile?.label||`You sided with the group on ${bracket.me.recap.withGroup} of ${bracket.me.recap.voted}.`}</h2></div></div>
          <div className="my-facts">{bracket.me.profile&&<p>{bracket.me.profile.line}</p>}{bracket.me.profile&&<p>With the group on {bracket.me.recap.withGroup} of {bracket.me.recap.voted} matchups.</p>}{bracket.me.recap.hotTake&&<p><strong>Hot take:</strong> {bracket.me.recap.hotTake.pick} over {bracket.me.recap.hotTake.over}.</p>}{bracket.me.recap.loneWolf.length>0&&<p><strong>Stood alone for:</strong> {bracket.me.recap.loneWolf.join(', ')}.</p>}{bracket.me.recap.champion!==null&&<p>{bracket.me.recap.champion?'You called the champion.':'You backed the runner-up in the final.'}</p>}</div>
          <div className="toolbar">{bracket.ai&&!bracket.me.profile&&bracket.me.recap.voted>=3&&<button className="secondary" disabled={busy} onClick={()=>action('profile')}><Sparkles size={16}/> What’s my taste?</button>}<button className="secondary" disabled={busy} onClick={()=>card('recap')}><Download size={16}/> Share my scorecard</button></div>
        </section>}

        {bracket.watch&&<section className="watchlist"><div className="section-heading"><div><p className="eyebrow">Make it a movie night</p><h2>The watched checklist</h2></div><span className="secondary-text">{bracket.entries.filter(e=>e.watched).length} of {bracket.entries.length} watched</span></div><div className="watch-grid">{bracket.entries.map(entry=><label key={entry.id} className={'watch-row '+(entry.watched?'watched':'')}><input disabled={!bracket.host||busy} type="checkbox" checked={entry.watched} onChange={event=>action('watched',{entry:entry.id,watched:event.target.checked})}/><span>{entry.name}</span>{entry.watched&&<Eye size={16}/>}</label>)}</div><p className="help">{bracket.host?'Mark movies as you watch. These checks don’t affect advancement.':'The host keeps this list up to date. Watched marks don’t affect advancement.'}</p></section>}

        <section className="next-steps"><div><p className="eyebrow">{bracket.host?'Keep it going':'Your turn to host'}</p><h2>{champion?(bracket.host?'Run it again?':'Think your group would pick differently?'):'Make a bracket of your own.'}</h2><p>{champion?'Start a fresh copy with the same contenders, or build something new.':'Any topic, any group. It takes about a minute.'}</p></div><div className="toolbar">{champion&&<button className="secondary" disabled={busy} onClick={()=>{track('cta',bracket.id,'rerun');copyBracket('group');}}><Users size={16}/> {bracket.host?'Run it again':'Play this with my group'}</button>}<a className="primary" href="/new" onClick={()=>{savedDraft('');track('cta',bracket.id,'new');}}><Plus size={16}/> Make a new bracket</a></div></section>
      </>}
    </main>}
    {reveal.length>0&&<Reveal matches={reveal} names={names} onDone={()=>setReveal([])}/>}
    {signingIn&&<SignIn onClose={()=>{joining.current=false;setSigningIn(false);}} onSignedIn={signedIn}/>}
    <footer className="footer"><a href="/" onClick={event=>{event.preventDefault();router.push('/');}}>Bracket Nite</a><span>A few favorites. One champion.</span><span className="footer-links"><a className="footer-note" href="/brackets">Browse public brackets</a><a className="footer-note" href="/help">How it works</a></span></footer>
  </div>;
}
