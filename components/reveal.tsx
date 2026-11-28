'use client';
import {useEffect,useState} from 'react';
import {Trophy} from 'lucide-react';
import type {Counts,Match} from '@/lib/engine';

export type Revealed=Omit<Match,'counts'>&{counts:Counts|null;verdicts:string[];notes?:{id:string;name:string;note:string}[]};

/** One result: the bars fill, then the winner and the verdict land. */
function Result({match,names}:{match:Revealed;names:Record<string,string>}){
  const [stage,setStage]=useState(0);
  useEffect(()=>{
    const fill=setTimeout(()=>setStage(1),80),land=setTimeout(()=>setStage(2),1700);
    return ()=>{clearTimeout(fill);clearTimeout(land);};
  },[]);
  const counts=match.counts||{},total=(counts[match.a!]||0)+(counts[match.b!]||0);
  return <>
    <div className="reveal-rows" aria-live="polite">{[match.a!,match.b!].map(id=>{
      const votes=counts[id]||0,won=stage===2&&match.winner===id;
      return <div key={id} className={'reveal-row '+(won?'reveal-won':'')}>
        <div className="reveal-name"><span>{names[id]}</span>{won&&<Trophy size={18} aria-label="Winner"/>}</div>
        <div className="reveal-track"><div className="reveal-bar" style={{width:stage?`${total?Math.max(4,votes/total*100):4}%`:'0%'}}/></div>
        <span className="reveal-votes">{stage===2?`${votes} ${votes===1?'vote':'votes'}`:'…'}</span>
      </div>;
    })}</div>
    <div className="reveal-verdict">{stage===2&&<><strong>{names[match.winner!]} advances.</strong>{match.verdicts.map(v=><span className="verdict" key={v}>{v}</span>)}</>}</div>
    {stage===2&&!!match.notes?.length&&<ul className="notes reveal-notes">{match.notes.slice(0,2).map(n=><li key={n.id}><strong>{n.name}</strong><span>{n.note}</span></li>)}</ul>}
  </>;
}

/** The moment a vote closes. Several results from one round play one after another. */
export function Reveal({matches,names,onDone}:{matches:Revealed[];names:Record<string,string>;onDone:()=>void}){
  const [at,setAt]=useState(0);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onDone();};
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  },[onDone]);
  const match=matches[at],last=at===matches.length-1;
  if(!match)return null;
  return <div className="signin-overlay" role="dialog" aria-modal="true" aria-labelledby="reveal-title" onClick={e=>{if(e.target===e.currentTarget)onDone();}}>
    <div className="signin-card reveal-card">
      <p className="eyebrow" id="reveal-title">{matches.length>1?`The votes are in · ${at+1} of ${matches.length}`:'The votes are in'}</p>
      <Result key={match.id} match={match} names={names}/>
      <button className="primary" autoFocus onClick={()=>last?onDone():setAt(at+1)}>{last?'Back to the bracket':'Next result'}</button>
    </div>
  </div>;
}
