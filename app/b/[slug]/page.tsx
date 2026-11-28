import type {Metadata} from 'next';
import {pathOf,roundCount,roundName} from '@/lib/brackets';
import {championOf,ready} from '@/lib/engine';
import {store} from '@/lib/store';
import BracketApp from '../../ui';

type Props={params:Promise<{slug:string}>};

/** Per-bracket title and description, so a pasted link says what it is. Only public brackets are indexed. */
export async function generateMetadata({params}:Props):Promise<Metadata>{
  const row=await store().find((await params).slug).catch(()=>null);
  if(!row||row.data.status==='draft')return {title:'Bracket',robots:{index:false,follow:false}};
  const t=row.data,champion=championOf(t),live=t.matches.find(ready);
  const name=(id:string|null)=>t.entries.find(e=>e.id===id)?.name;
  const description=champion?`${champion.name} won it all. See how all ${t.entries.length} contenders fared, then run it with your own group.`
    :live?`${roundName(live.round,roundCount(t))}: ${name(live.a)} or ${name(live.b)}? ${t.mode==='group'?'Cast your vote.':'Follow along.'}`
    :`${t.entries.length} contenders. One champion.`;
  return {
    title:t.title,description,
    alternates:{canonical:pathOf(row)},
    robots:row.visibility==='public'?{index:true,follow:true}:{index:false,follow:false},
    openGraph:{title:champion?`${champion.name} wins ${t.title}`:t.title,description,url:pathOf(row)},
  };
}
export default async function Bracket({params}:Props){return <BracketApp view="bracket" slug={(await params).slug}/>}
