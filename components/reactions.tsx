'use client';
import {useState} from 'react';
import {X} from 'lucide-react';
import {REACTIONS} from '@/lib/engine';

export type Note={id:string;name:string;note:string};
type Reacted={id:string;closed:boolean;reactions:Record<string,number>;myReaction:{kind:string;note:string|null}|null;notes:Note[]};

/** Reactions under a matchup, with an optional one-line comment that shows once voting closes. */
export function Reactions({match,me,host,joinable,notesAllowed,busy,react,remove}:{match:Reacted;me:string|null;host:boolean;joinable:boolean;notesAllowed:boolean;busy:boolean;react:(kind:string,note:string|null)=>void;remove:(participant?:string)=>void}){
  const mine=match.myReaction;
  const [note,setNote]=useState(mine?.note||'');
  return <div className="reactions">
    <div className="reaction-bar" role="group" aria-label="Reactions to this matchup">
      {REACTIONS.map(r=>{
        const n=match.reactions[r.id]||0,on=mine?.kind===r.id;
        return <button type="button" key={r.id} className={'reaction '+(on?'reaction-on':'')} aria-pressed={on} aria-label={`${r.label}${n?', '+n:''}`} title={r.label} disabled={busy||!me} onClick={()=>on?remove():react(r.id,mine?.note??null)}><span aria-hidden="true">{r.mark}</span>{n>0&&<span className="reaction-count">{n}</span>}</button>;
      })}
      {!me&&joinable&&<span className="reaction-hint">Join the vote to react.</span>}
    </div>
    {me&&mine&&notesAllowed&&<form className="note-form" onSubmit={e=>{e.preventDefault();react(mine.kind,note.trim()||null);}}>
      <label className="sr-only" htmlFor={'note-'+match.id}>Add a comment</label>
      <input id={'note-'+match.id} value={note} maxLength={80} placeholder="Say why, in a line (optional)" onChange={e=>setNote(e.target.value)}/>
      <button className="secondary" disabled={busy||note.trim()===(mine.note||'')}>{mine.note?'Update':'Post'}</button>
    </form>}
    {mine?.note&&!match.closed&&<p className="reaction-hint">Your comment shows when voting closes.</p>}
    {match.notes.length>0&&<ul className="notes">{match.notes.map(n=><li key={n.id}><strong>{n.name}</strong><span>{n.note}</span>{(host||n.id===me)&&<button type="button" className="note-remove" aria-label={'Remove the comment by '+n.name} disabled={busy} onClick={()=>remove(n.id)}><X size={14}/></button>}</li>)}</ul>}
  </div>;
}
