'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {Flag} from 'lucide-react';
import {SignIn} from '@/components/sign-in';
import type {AdminAction,AdminBracket,AdminHost} from '@/lib/store';

type Overview={admin:string;log:AdminAction[];brackets:AdminBracket[];hosts:AdminHost[];week:Record<string,number>;month:Record<string,number>};
type Detail={id:string;title:string;owner:string;path:string;pictures:{entry:string;name:string;url:string;page:string}[];comments:{match:string;matchup:string;participant:string;name:string;note:string}[]};
const EVENTS=[['create','Brackets made'],['start','Brackets started'],['complete','Champions crowned'],['join','Players joined'],['copy','Copies made'],['share','Links shared'],['card','Share images'],['ref_visit','Visits from a shared link'],['ai_draft','AI drafts'],['delete','Deleted by hosts']] as const;
const day=(iso:string)=>new Date(iso).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const moment=(iso:string)=>new Date(iso).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const DID:Record<string,string>={delete:'Deleted the bracket',unlist:'Unlisted the bracket',picture:'Removed a picture',comment:'Removed a comment'};
const about=(a:AdminAction)=>{const d=a.detail||{};return a.action==='picture'?String(d.entry||''):a.action==='comment'?`${d.player}: “${d.comment}”`:'';};
class Refused extends Error{constructor(message:string,public status:number,public email?:string){super(message);}}

/** The moderator's desk: clean up brackets, review pictures and comments, see who is hosting. */
export function Admin(){
  const [data,setData]=useState<Overview|null>(null), [detail,setDetail]=useState<Detail|null>(null), [door,setDoor]=useState<'checking'|'signin'|{email?:string}|null>('checking'), [signingIn,setSigningIn]=useState(false);
  const [error,setError]=useState(''), [busy,setBusy]=useState(false), [confirming,setConfirming]=useState<string|null>(null), [filter,setFilter]=useState('');

  const call=useCallback(async<T,>(query='',body?:unknown):Promise<T>=>{
    const response=await fetch('/api/admin'+query,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
    const result=await response.json();
    if(!response.ok)throw new Refused(result.error||'Something went wrong.',response.status,result.email);
    return result as T;
  },[]);
  // The server decides who gets in: a signed-in account on the admin list.
  const refused=useCallback((e:unknown)=>{const r=e as Refused;setData(null);if(r.status===401)setDoor('signin');else if(r.status===403)setDoor({email:r.email});else{setDoor({});setError(r.message);}},[]);
  const open=useCallback(()=>call<Overview>().then(d=>{setData(d);setDoor(null);setError('');}).catch(refused),[call,refused]);
  useEffect(()=>{call<Overview>().then(d=>{setData(d);setDoor(null);}).catch(refused);},[call,refused]);
  const signOut=async()=>{await fetch('/api/auth/logout',{method:'POST'});setData(null);setDetail(null);setDoor('signin');};

  async function act(body:Record<string,unknown>){
    setBusy(true);setError('');
    try{
      await call('',body);setConfirming(null);
      if(body.action==='delete'&&detail?.id===body.id)setDetail(null);
      else if(detail)setDetail(await call<Detail>('?id='+detail.id));
      setData(await call<Overview>());
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function review(id:string){
    setBusy(true);setError('');
    try{setDetail(detail?.id===id?null:await call<Detail>('?id='+id));}catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  const shown=data?.brackets.filter(b=>!filter.trim()||(b.title+' '+b.owner).toLowerCase().includes(filter.trim().toLowerCase()))||[];

  return <div className="app">
    <header className="header"><div className="header-inner"><Link className="brand" href="/"><Flag size={21} aria-hidden="true"/><span>Bracket Nite</span></Link><nav aria-label="Admin">{data&&<span className="admin-who">{data.admin}</span>}{door!=='checking'&&door!=='signin'&&<button className="nav-button" onClick={signOut}>Sign out</button>}</nav></div></header>
    {error&&<div role="alert" className="alert"><span>{error}</span></div>}
    <main className="admin"><p className="eyebrow">Behind the table</p><h1>Admin</h1>
    {signingIn&&<SignIn onClose={()=>setSigningIn(false)} onSignedIn={()=>{setSigningIn(false);setDoor('checking');void open();}}/>}
    {!data?<div className="form-panel admin-lock"><div className="form-content">{door==='checking'?<p className="help">Checking your account…</p>
      :door==='signin'?<><p>Admin is open to designated accounts only.</p><button className="primary" onClick={()=>setSigningIn(true)}>Sign in</button></>
      :<><p>{door?.email?<>You’re signed in as <strong>{door.email}</strong>, which doesn’t have admin access.</>:'The admin page could not be opened.'}</p><button className="secondary" onClick={signOut}>Use a different account</button></>}</div></div>:<>
      <section className="admin-section"><h2>Last 7 and 30 days</h2><div className="admin-stats">{EVENTS.map(([name,label])=><div key={name}><span>{label}</span><strong>{data.week[name]||0}</strong><small>{data.month[name]||0} in 30 days</small></div>)}</div></section>

      <section className="admin-section"><div className="section-heading"><h2>Brackets <span className="secondary-text">newest {data.brackets.length}</span></h2><label className="sr-only" htmlFor="admin-filter">Filter by title or host</label><input id="admin-filter" className="admin-filter" placeholder="Filter by title or host" value={filter} onChange={e=>setFilter(e.target.value)}/></div>
        <div className="admin-scroll"><table className="admin-table"><thead><tr><th>Bracket</th><th>Host</th><th>State</th><th>Players</th><th>Pictures</th><th>Comments</th><th>Made</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
          {shown.map(b=><tr key={b.id} className={detail?.id===b.id?'admin-open':''}><td><a href={'/b/'+(b.slug||b.id)} target="_blank" rel="noreferrer">{b.title}</a><small>{b.entries} entries · {b.mode==='group'?'vote together':'picks'}</small></td><td>{b.owner}</td>
            <td><span className={'status '+b.status}>{b.status==='draft'?'Setting up':b.status==='complete'?'Finished':'In play'}</span>{b.visibility==='public'&&<small>Public</small>}{b.archived&&<small>Archived</small>}</td><td>{b.players}</td><td>{b.pictures}</td><td>{b.comments}</td><td>{day(b.created)}</td>
            <td className="admin-actions">{confirming===b.id?<><span>Delete for good?</span><button className="text-button admin-danger" disabled={busy} onClick={()=>act({action:'delete',id:b.id})}>Yes, delete</button><button className="text-button" onClick={()=>setConfirming(null)}>Cancel</button></>:<>
              {(b.pictures>0||b.comments>0)&&<button className="text-button" disabled={busy} onClick={()=>review(b.id)}>{detail?.id===b.id?'Close':'Review'}</button>}
              {b.visibility==='public'&&<button className="text-button" disabled={busy} onClick={()=>act({action:'unlist',id:b.id})}>Unlist</button>}
              <button className="text-button admin-danger" disabled={busy} onClick={()=>setConfirming(b.id)}>Delete</button></>}</td></tr>)}
          {!shown.length&&<tr><td colSpan={8}>No brackets match.</td></tr>}
        </tbody></table></div>
      </section>

      {detail&&<section className="admin-section admin-review"><div className="section-heading"><h2>Review: {detail.title}</h2><a className="text-button" href={detail.path} target="_blank" rel="noreferrer">Open the bracket</a></div>
        <h3>Pictures</h3>{detail.pictures.length?<div className="picture-grid">{detail.pictures.map(p=><div className="picture-tile" key={p.entry}>
          {/* eslint-disable-next-line @next/next/no-img-element -- hotlinked from Wikimedia */}
          <img className="admin-picture" src={p.url} alt="" loading="lazy" referrerPolicy="no-referrer"/>
          <div className="picture-body"><strong>{p.name}</strong><small>{p.page}</small><div className="picture-actions"><button className="text-button admin-danger" disabled={busy} onClick={()=>act({action:'picture',id:detail.id,entry:p.entry})}>Remove picture</button></div></div></div>)}</div>:<p className="help">No pictures.</p>}
        <h3>Comments</h3>{detail.comments.length?<ul className="notes admin-notes">{detail.comments.map(c=><li key={c.match+c.participant}><strong>{c.name}</strong><span>{c.note}<small>{c.matchup}</small></span><button className="text-button admin-danger" disabled={busy} onClick={()=>act({action:'comment',id:detail.id,match:c.match,participant:c.participant})}>Remove</button></li>)}</ul>:<p className="help">No comments.</p>}
      </section>}

      <section className="admin-section"><h2>Hosts <span className="secondary-text">{data.hosts.length}</span></h2>
        <div className="admin-scroll"><table className="admin-table"><thead><tr><th>Host</th><th>Brackets</th><th>Players drawn</th><th>Latest bracket</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
          {data.hosts.map(h=><tr key={h.owner}><td>{h.owner}</td><td>{h.brackets}</td><td>{h.players}</td><td>{day(h.latest)}</td><td className="admin-actions"><button className="text-button" onClick={()=>{setFilter(h.owner);window.scrollTo({top:0,behavior:'smooth'});}}>Show their brackets</button></td></tr>)}
        </tbody></table></div>
      </section>

      <section className="admin-section admin-log"><h2>Admin activity <span className="secondary-text">latest {data.log.length}</span></h2>
        {data.log.length?<div className="admin-scroll"><table className="admin-table"><thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Bracket</th><th>Host</th></tr></thead><tbody>
          {data.log.map((a,i)=><tr key={a.at+i}><td>{moment(a.at)}</td><td>{a.admin}</td><td>{DID[a.action]||a.action}{about(a)&&<small>{about(a)}</small>}</td><td>{a.title}</td><td>{a.owner}</td></tr>)}
        </tbody></table></div>:<p className="help">Nothing yet. Every delete, unlist and removal made here is recorded with the account that made it.</p>}
      </section>
    </>}</main>
  </div>;
}
