'use client';
import {useState} from 'react';
import {Image as ImageIcon,LoaderCircle} from 'lucide-react';
import type {Entry} from '@/lib/engine';

export const wikiLink=(page:string)=>'https://en.wikipedia.org/wiki/'+encodeURIComponent(page.replace(/ /g,'_'));

/** An entry's picture, straight from Wikimedia. Decorative: the name is always beside it. */
export function Picture({entry,className}:{entry:Pick<Entry,'image'>|undefined;className:string}){
  if(!entry?.image)return null;
  // eslint-disable-next-line @next/next/no-img-element -- hotlinked from Wikimedia, which already serves a sized thumbnail
  return <img className={className} src={entry.image.url} alt="" loading="lazy" referrerPolicy="no-referrer"/>;
}

/** Credit line for the pictures on screen, linking each to its Wikipedia article. */
export function PictureCredit({entries}:{entries:(Entry|undefined)[]}){
  const shown=entries.filter((e):e is Entry=>!!e?.image);
  if(!shown.length)return null;
  return <p className="picture-credit">Pictures from Wikipedia: {shown.map((e,i)=><span key={e.id}>{i>0&&', '}<a href={wikiLink(e.image!.page)} target="_blank" rel="noreferrer">{e.image!.page}</a></span>)}</p>;
}

/** The host's picture review during setup: find them all, then swap or remove any that miss. */
export function PicturesPanel({entries,busy,act}:{entries:Entry[];busy:boolean;act:(extra:Record<string,unknown>)=>Promise<boolean>}){
  const [kind,setKind]=useState(''), [editing,setEditing]=useState<string|null>(null), [words,setWords]=useState(''), [searched,setSearched]=useState(false);
  const withPicture=entries.filter(e=>e.image).length;
  return <section className="form-panel pictures-panel"><div className="panel-label"><ImageIcon size={17}/> Pictures</div><div className="form-content">
    <p className="help">Put a picture on every contender. We look each one up on Wikipedia, and you can swap or remove any that miss.</p>
    <div className="picture-row"><label className="field">What kind of thing are they? <input value={kind} maxLength={40} placeholder="film, TV series, band (optional)" onChange={e=>setKind(e.target.value)}/></label>
      <button type="button" className="secondary" disabled={busy||withPicture===entries.length} onClick={async()=>{if(await act({kind}))setSearched(true);}}>{busy?<LoaderCircle className="spin" size={17}/>:<ImageIcon size={17}/>} {withPicture?'Find the rest':'Find pictures'}</button>
      {withPicture>0&&<button type="button" className="text-button" disabled={busy} onClick={()=>act({clear:true})}>Remove all</button>}</div>
    {(withPicture>0||searched)&&<><p className="help" role="status">{withPicture} of {entries.length} have a picture.{searched&&withPicture<entries.length?' Search for the others by name below, or leave them without one.':''}</p>
    <div className="picture-grid">{entries.map(entry=><div className="picture-tile" key={entry.id}>
      {entry.image?<Picture entry={entry} className="picture-thumb"/>:<span className="picture-thumb picture-none">No picture</span>}
      <div className="picture-body"><strong>{entry.name}</strong>
      {editing===entry.id?<form onSubmit={async e=>{e.preventDefault();if(await act({entry:entry.id,query:words}))setEditing(null);}}><label className="sr-only" htmlFor={'find-'+entry.id}>Search Wikipedia for {entry.name}</label><input id={'find-'+entry.id} autoFocus value={words} maxLength={120} onChange={e=>setWords(e.target.value)}/><button className="text-button" disabled={busy||!words.trim()}>Search</button><button type="button" className="text-button" onClick={()=>setEditing(null)}>Cancel</button></form>
      :<div className="picture-actions"><button type="button" className="text-button" disabled={busy} onClick={()=>{setEditing(entry.id);setWords(entry.name);}}>{entry.image?'Change':'Find one'}</button>{entry.image&&<button type="button" className="text-button" disabled={busy} onClick={()=>act({entry:entry.id,remove:true})}>Remove</button>}</div>}</div>
    </div>)}</div></>}
  </div></section>;
}
