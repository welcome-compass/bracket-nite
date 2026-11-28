import type {Metadata} from 'next';
import Link from 'next/link';
import {Flag,Trophy} from 'lucide-react';
import {store} from '@/lib/store';

export const revalidate=300;
export const metadata:Metadata={title:'Public brackets',description:'Brackets anyone can vote in or play with their own group: movies, food, music and more.',alternates:{canonical:'/brackets'}};

/** The public gallery. Server-rendered so search engines can read it. */
export default async function Gallery(){
  const brackets=await store().publicBrackets(60).catch(()=>[]);
  return <div className="app">
    <header className="header"><div className="header-inner"><Link className="brand" href="/"><Flag size={21} aria-hidden="true"/><span>Bracket Nite</span></Link><nav aria-label="Main navigation"><Link className="nav-button" href="/">My brackets</Link></nav></div></header>
    <main className="gallery"><p className="eyebrow">Open to everyone</p><h1>Public brackets.</h1><p className="lead">Vote in one that’s running, or play any of them with your own group.</p>
      {brackets.length?<div className="saved-grid gallery-grid">{brackets.map(b=><a className={'saved-card '+(b.status==='complete'?'saved-complete':'')} key={b.id} href={'/b/'+b.slug}>
        <span className="saved-icon">{b.status==='complete'?<Trophy/>:<Flag/>}</span>
        <div className="saved-body"><h2>{b.title}</h2><p>{b.entries} contenders{b.players?` · ${b.players} ${b.players===1?'voter':'voters'}`:''}{b.plays?` · played by ${b.plays} ${b.plays===1?'group':'groups'}`:''}</p>{b.champion&&<p>Champion: {b.champion}</p>}</div>
        <span className={'status '+b.status}>{b.status==='complete'?'Champion crowned':'Voting open'}</span>
      </a>)}</div>:<div className="empty-state"><Flag size={27}/><div><h3>The first public bracket could be yours.</h3><p>Choose “Public” when you build a bracket and it will appear here.</p></div></div>}
      <p className="gallery-cta"><Link className="primary" href="/new">Make a bracket</Link></p>
    </main>
    <footer className="footer"><Link href="/">Bracket Nite</Link><span>A few favorites. One champion.</span><Link className="footer-note" href="/help">How it works</Link></footer>
  </div>;
}
