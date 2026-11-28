import type {Metadata} from 'next';
import Link from 'next/link';
import {Flag} from 'lucide-react';
import {starters,type Starter} from '@/lib/starters';

export const metadata:Metadata={title:'Ready-made lists',description:'Start a bracket from a ranked list: the best movies of the century, the best Christmas movies, the greatest heroes and villains and more, each credited to the publication that ranked it.',alternates:{canonical:'/lists'}};

const SHOWN=8;
const groups:[Starter['group'],string,string][]=[
  ['holiday','Holiday movies','Four takes on the Christmas canon. Each field is one publication’s ranking, never a mix.'],
  ['movies','Greatest movies','The big polls, top seeds first.'],
  ['beyond','Heroes, villains and songs','Brackets that aren’t about picking a film.'],
  ['house','House lists','Our own, just for fun.'],
];
const rows=(entries:string[],from:number)=>entries.map((name,i)=><li key={name}><span>{from+i}</span><span>{name}</span></li>);

function Card({list}:{list:Starter}){
  const source=list.sources?.[0],deep=list.entries.length>=32,rest=list.entries.slice(SHOWN),start='/new?starter='+list.id;
  return <article className="list-card" id={list.id}>
    {source&&<p className="list-source">Ranked by {source.name.replace(/^the /,'')}</p>}
    <h2>{list.title}</h2>
    <p>{list.blurb}</p>
    {source&&<p className="credit">The top {list.entries.length} from <a href={source.url} target="_blank" rel="noreferrer">{source.name}, {source.list}</a>, in the order published. Bracket Nite is not affiliated with it.</p>}
    <ol className="list-preview">{rows(list.entries.slice(0,SHOWN),1)}</ol>
    {!!rest.length&&<details><summary>Show all {list.entries.length}</summary><ol className="list-preview">{rows(rest,SHOWN+1)}</ol></details>}
    <div className="list-actions">{deep
      ?<><Link className="primary" href={start} aria-label={`Start a bracket with the top 16 of ${list.title}, ${source?.name||'house list'}`}>Start with the top 16</Link><Link className="secondary" href={start+'&size=32'} aria-label={`Start a bracket with the top 32 of ${list.title}, ${source?.name||'house list'}`}>Top 32</Link></>
      :<Link className="primary" href={start} aria-label={`Start a bracket with ${list.title}, ${source?.name||'house list'}`}>Start with this list</Link>}</div>
  </article>;
}

/** Every ready-made list with a preview of its field. Sourced lists each come from one credited ranking. */
export default function Lists(){
  return <div className="app">
    <header className="header"><div className="header-inner"><Link className="brand" href="/"><Flag size={21} aria-hidden="true"/><span>Bracket Nite</span></Link><nav aria-label="Main navigation"><Link className="nav-button" href="/brackets">Browse</Link><Link className="nav-button" href="/">My brackets</Link></nav></div></header>
    <main className="gallery"><p className="eyebrow">Borrow a list</p><h1>Ready-made lists.</h1><p className="lead">Tap a list to start a bracket from it. You can edit every entry before the first vote.</p>
      {groups.map(([group,title,about])=><section key={group}><h2 className="list-heading">{title}</h2><p className="list-about">{about}</p>
        <div className="list-grid">{starters.filter(s=>s.group===group).map(list=><Card key={list.id} list={list}/>)}</div></section>)}
      <p className="gallery-cta"><Link className="secondary" href="/new">Or start from scratch</Link></p>
    </main>
    <footer className="footer"><Link href="/">Bracket Nite</Link><span>A few favorites. One champion.</span></footer>
  </div>;
}
