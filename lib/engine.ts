/** Pure bracket rules. No I/O, so the server, the browser and the tests share it. */
export type Entry={id:string;name:string;watched:boolean;tag?:string;image?:{url:string;page:string}};
/** The fixed set of reactions a player can leave on a matchup. */
export const REACTIONS=[{id:'tough',mark:'🔥',label:'Tough call'},{id:'robbed',mark:'😱',label:'Robbery'},{id:'easy',mark:'😂',label:'Too easy'},{id:'pain',mark:'💀',label:'This hurts'},{id:'love',mark:'❤️',label:'Love them both'}] as const;
export type Counts=Record<string,number>;
export type Match={id:string;round:number;index:number;a:string|null;b:string|null;winner:string|null;closed:boolean;bye:boolean;counts?:Counts;tiebreak?:boolean};
export type Tournament={
 title:string;mode:'group'|'personal'|'host';watch:boolean;status:'draft'|'active'|'complete';
 entries:Entry[];order:string[];matches:Match[];
 /** Seeds mean something: the list was ranked, so 1 meets the lowest seed and upsets are called out. */
 seeded?:boolean;
 /** Players may call the whole bracket before the first matchup closes. */
 predictions?:boolean;
 /** Hours each round stays open before it closes itself. Empty means the host closes by hand. */
 roundHours?:number|null;roundEnds?:string|null;
 source?:string;root?:string;ref?:string;recap?:string;
 /** Put away by the host: off their list and the public gallery, but the link still works. */
 archived?:boolean;
 /** The starter list this bracket began from, so its sources stay credited. */
 basedOn?:string;
 /** The host gets round and champion emails unless they turn them off. */
 hostNotify?:boolean;
 /** Brackets from before votes moved to their own table. Read once by `upgrade`, then dropped. */
 participants?:Record<string,{name:string;hash?:string;account?:string}>;votes?:Record<string,Record<string,string>>;
};
export type Picks=Record<string,string>;

export function fail(message:string):never{throw new Error(message)}
export function validateEntries(names:unknown):string[]{
 if(!Array.isArray(names)||names.length<2||names.length>64)fail('Add between 2 and 64 entries.');
 const clean=names.map(n=>typeof n==='string'?n.trim():'');
 if(clean.some(n=>!n||n.length>120))fail('Each entry needs a name of 1–120 characters.');
 if(new Set(clean.map(n=>n.toLowerCase())).size!==clean.length)fail('Give each entry a different name.');
 return clean;
}
/** Seed numbers in bracket order for a field of `size`: [1,4,2,3] for 4, so 1 and 2 can only meet in the final. */
export function seedSlots(size:number):number[]{
 let slots=[1];
 while(slots.length<size)slots=slots.flatMap(s=>[s,slots.length*2+1-s]);
 return slots;
}
export function generate(order:string[],seeded=false):Match[]{
 let size=2;while(size<order.length)size*=2;
 const matches:Match[]=[];
 const open=(i:number,a:string,b:string|null)=>matches.push({id:`0-${i}`,round:0,index:i,a,b,winner:b?null:a,closed:!b,bye:!b});
 if(seeded){
  const slots=seedSlots(size);
  for(let i=0;i<size/2;i++){const [top,low]=[slots[i*2],slots[i*2+1]].sort((x,y)=>x-y);open(i,order[top-1],order[low-1]??null);}
 }else{
  const byes=size-order.length;let cursor=0;
  for(let i=0;i<size/2;i++)open(i,order[cursor++],i<byes?null:order[cursor++]);
 }
 for(let r=1,n=size/4;n>=1;r++,n/=2)for(let i=0;i<n;i++)matches.push({id:`${r}-${i}`,round:r,index:i,a:null,b:null,winner:null,closed:false,bye:false});
 propagate(matches);return matches;
}
export function propagate(matches:Match[]){for(const m of matches){if(!m.round)continue;const left=matches.find(x=>x.round===m.round-1&&x.index===m.index*2)!;const right=matches.find(x=>x.round===m.round-1&&x.index===m.index*2+1)!;m.a=left.closed?left.winner:null;m.b=right.closed?right.winner:null;}}
export function ready(m:Match){return !!(m.a&&m.b&&!m.closed)}
export const seedOf=(t:Pick<Tournament,'order'>,id:string)=>t.order.indexOf(id)+1;
/** The round being played: the earliest one with an undecided matchup. */
export function currentRound(t:Pick<Tournament,'matches'>){const open=t.matches.find(m=>!m.closed);return open?open.round:null;}
export function championOf(t:Pick<Tournament,'matches'|'status'|'entries'>){
 const id=t.status==='complete'?t.matches.at(-1)?.winner:null;
 return id?t.entries.find(e=>e.id===id)||null:null;
}

/**
 * Decides one matchup. In a group bracket the votes decide and `pick` only breaks a tie or an empty vote;
 * otherwise `pick` is the host's choice.
 */
export function close(t:Tournament,id:string,pick?:string,counts:Counts={},now=Date.now()){
 const m=t.matches.find(x=>x.id===id);if(!m||!ready(m)||t.status!=='active')fail('This matchup has already closed or is not ready.');
 let winner=pick,frozen:Counts|undefined,tied=false;
 if(t.mode==='group'){
  const a=counts[m.a!]||0,b=counts[m.b!]||0;
  frozen={[m.a!]:a,[m.b!]:b};
  if(a!==b)winner=a>b?m.a!:m.b!;else tied=true;
 }
 if(!winner||![m.a,m.b].includes(winner))fail(t.mode==='group'?'Votes are tied or empty. Choose the deciding winner.':'Choose a winner.');
 if(frozen)m.counts=frozen;if(tied)m.tiebreak=true;
 m.winner=winner;m.closed=true;propagate(t.matches);
 if(t.matches.at(-1)?.closed){t.status='complete';t.roundEnds=null;}
 else if(t.roundHours&&m.round<(currentRound(t)??0))t.roundEnds=deadline(t.roundHours,now);
}
export const deadline=(hours:number,now=Date.now())=>new Date(now+hours*3600_000).toISOString();
export function due(t:Tournament,now=Date.now()){return t.status==='active'&&!!t.roundEnds&&Date.parse(t.roundEnds)<=now;}
/** Closes every open matchup in the current round. A tie goes to the better seed. */
export function closeRound(t:Tournament,tally:Record<string,Counts>,now=Date.now()){
 const round=currentRound(t);if(t.status!=='active'||round===null)fail('This bracket is not active.');
 for(const m of t.matches.filter(x=>x.round===round&&ready(x))){
  const better=seedOf(t,m.a!)<seedOf(t,m.b!)?m.a!:m.b!;
  close(t,m.id,better,tally[m.id],now);
 }
}

/** Short verdicts for a decided matchup, most notable first. */
export function verdicts(t:Pick<Tournament,'order'|'seeded'|'mode'|'entries'>,m:Match):string[]{
 if(!m.closed||m.bye||!m.winner)return [];
 const loser=m.winner===m.a?m.b!:m.a!,out:string[]=[];
 if(t.seeded&&seedOf(t,m.winner)-seedOf(t,loser)>=Math.max(2,t.entries.length/4))out.push('Upset');
 if(t.mode!=='group'||!m.counts)return out;
 const won=m.counts[m.winner]||0,lost=m.counts[loser]||0,total=won+lost;
 if(m.tiebreak)out.push(total?'Tiebreak':'No votes cast');
 else if(total>=3&&lost===0)out.push('Unanimous');
 else if(total>=4&&won/total>=.8)out.push('Landslide');
 else if(total>=3&&won-lost===1)out.push('Decided by one vote');
 return out;
}

/** Points for calling a matchup right double each round. */
export const points=(round:number)=>2**round;
export function validatePicks(t:Tournament,picks:unknown):Picks{
 if(!picks||typeof picks!=='object'||Array.isArray(picks))fail('Pick a winner for every matchup.');
 const chosen=picks as Record<string,unknown>,sim=generate(t.order,t.seeded),clean:Picks={};
 for(const m of sim){
  if(m.bye)continue;
  const pick=chosen[m.id];
  if(typeof pick!=='string'||![m.a,m.b].includes(pick))fail('Pick a winner for every matchup.');
  m.winner=pick;m.closed=true;clean[m.id]=pick;propagate(sim);
 }
 return clean;
}
export function predictionsOpen(t:Tournament){return !!t.predictions&&t.status==='active'&&!t.matches.some(m=>m.closed&&!m.bye);}
export function scorePicks(t:Pick<Tournament,'matches'>,picks:Picks){
 let score=0,right=0,decided=0;
 for(const m of t.matches){if(!m.closed||m.bye)continue;decided++;if(picks[m.id]===m.winner){right++;score+=points(m.round);}}
 return {score,right,decided};
}

export type Recap={voted:number;withGroup:number;loneWolf:string[];hotTake:{pick:string;over:string;share:number}|null;champion:boolean|null};
/** How one player's votes compared with the group, from decided matchups only. */
export function recapOf(t:Tournament,mine:Picks):Recap{
 const name=(id:string)=>t.entries.find(e=>e.id===id)?.name||'';
 const out:Recap={voted:0,withGroup:0,loneWolf:[],hotTake:null,champion:null};
 for(const m of t.matches){
  const pick=mine[m.id];if(!m.closed||m.bye||!pick||!m.counts)continue;
  const other=pick===m.a?m.b!:m.a!,total=(m.counts[pick]||0)+(m.counts[other]||0),share=total?(m.counts[pick]||0)/total:0;
  out.voted++;if(pick===m.winner)out.withGroup++;
  if(total>=3&&m.counts[pick]===1)out.loneWolf.push(name(pick));
  if(pick!==m.winner&&total>=2&&(!out.hotTake||share<out.hotTake.share))out.hotTake={pick:name(pick),over:name(other),share};
 }
 const last=t.matches.at(-1);
 if(t.status==='complete'&&last&&mine[last.id])out.champion=mine[last.id]===last.winner;
 return out;
}

/** How a copy's results line up with the bracket it was copied from. Only fair when both kept the same lineup. */
export function compare(mine:Tournament,original:Tournament){
 if(mine.order.join()!==original.order.join()||!!mine.seeded!==!!original.seeded)return null;
 let same=0,both=0;
 for(const m of mine.matches){const o=original.matches.find(x=>x.id===m.id);if(m.bye||!m.closed||!o?.closed)continue;both++;if(o.winner===m.winner)same++;}
 if(!both)return null;
 const theirs=championOf(original),ours=championOf(mine);
 return {same,both,theirChampion:theirs?.name||null,sameChampion:!!theirs&&!!ours&&theirs.id===ours.id};
}

/** Moves a bracket from the old single-row layout: freezes vote counts onto decided matchups. */
export function upgrade(t:Tournament){
 if(!t.votes)return t;
 for(const m of t.matches)if(m.closed&&!m.bye&&!m.counts&&t.mode==='group'){
  const counts:Counts={[m.a!]:0,[m.b!]:0};
  for(const pick of Object.values(t.votes[m.id]||{}))counts[pick]=(counts[pick]||0)+1;
  m.counts=counts;
 }
 return t;
}

export type Viewer={host:boolean;participant:{id:string;name:string}|null;myVotes:Picks;voters:Record<string,number>};
/** What a browser may see: no other player's votes, and no running totals until a matchup closes. */
export function publicView(t:Tournament,viewer:Viewer){
 const {participants:_p,votes:_v,ref:_r,...rest}=t;void _p;void _v;void _r;
 return {...rest,host:viewer.host,participant:viewer.participant,
  matches:t.matches.map(m=>({...m,counts:m.closed?m.counts||null:null,voters:m.closed?null:viewer.voters[m.id]||0,myVote:viewer.myVotes[m.id]||null,verdicts:verdicts(t,m)}))};
}
