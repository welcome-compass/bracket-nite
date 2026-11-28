import type {Metadata} from 'next';
import Link from 'next/link';
import {Flag} from 'lucide-react';

export const metadata:Metadata={title:'How it works',description:'How to run a bracket with friends on Bracket Nite: the two ways to play, timed rounds, inviting people, emails, predictions and more.',alternates:{canonical:'/help'}};

type Topic={id:string;title:string;body:React.ReactNode};
const topics:Topic[]=[
  {id:'start',title:'Getting started',body:<ol className="help-steps">
    <li><strong>Pick a topic and your contenders.</strong> Type or paste 2 to 64 entries, one per line, or borrow one of our <Link className="inline-link" href="/lists">starter lists</Link>, each credited to its source. You’ll sign in with your email first, so the bracket stays yours.</li>
    <li><strong>Choose how you’re playing.</strong> Vote together or make your own picks. More on both below.</li>
    <li><strong>Review the matchups.</strong> Shuffle, reorder the seeds, fix a name or add pictures. Nobody else can see the bracket yet.</li>
    <li><strong>Start it and share the link.</strong> Once it starts, the contenders are locked and the voting begins.</li>
  </ol>},
  {id:'modes',title:'Two ways to play',body:<>
    <p><strong>Vote together.</strong> Everyone you invite votes on every matchup, from anywhere. Most votes wins and moves on. Vote totals stay hidden until a matchup closes, then everyone sees the result at once.</p>
    <p><strong>Make your picks.</strong> You choose every winner yourself. Anyone with the link can follow along, and they can tap <em>Make my own picks</em> to fill out their own copy and compare it with yours.</p>
  </>},
  {id:'contenders',title:'Who picks the contenders?',body:<>
    <p>The host does. You set the list while setting up, and it locks the moment you start the bracket. Players vote on the matchups but can’t add or change entries.</p>
    <p>Want a different list? Anyone can use <em>Make my own picks</em> or, once a champion is crowned, <em>Play this with my group</em> to start a fresh copy they host themselves.</p>
  </>},
  {id:'timing',title:'Rounds and timing',body:<>
    <p>In a Vote together bracket, the host chooses how long each round runs: every 12 hours, every day, every 2 or 3 days, or every week. You can also close each matchup yourself instead.</p>
    <ul>
      <li>Each round’s deadline is set when that round opens. Pick “Every week” and round one closes a week after you start, round two a week after that, and so on.</li>
      <li>Every matchup in a round is open for the whole round, so players can vote on all of them whenever it suits them.</li>
      <li>Players can change their vote right up until the round closes.</li>
      <li>When time’s up, every open matchup is counted and the next round opens. A tie goes to the better seed.</li>
      <li>The host can close a round early from <em>Host controls</em>, or change the round length while the bracket is running.</li>
    </ul>
    <p className="help-example"><strong>Example:</strong> a 16-movie holiday bracket with weekly rounds has four rounds. Start it on December 1 and you’ll crown a champion around December 29.</p>
  </>},
  {id:'joining',title:'Inviting people and joining late',body:<>
    <p>Tap <em>Invite voters</em> to share the bracket’s link in a text, group chat or email. It’s the same link for everyone, and it works the whole way through.</p>
    <ul>
      <li>To vote, players open the link, type the name they want others to see and tap <em>Sign in to vote</em>. We email them a 6-digit code, no password needed, and they’re seated as soon as they enter it. Their votes follow them to any device.</li>
      <li>People can join any time before the champion is crowned. Late arrivals vote on whatever is open right now. Matchups that already closed stay as they are.</li>
      <li>Joining in round two? You just pick up from round two.</li>
      <li>Anyone with the link can watch without signing in. They just can’t vote.</li>
    </ul>
  </>},
  {id:'emails',title:'Emails',body:<>
    <p>Bracket Nite only emails people who ask for it, and every email links straight back to the bracket.</p>
    <ul>
      <li><strong>Round is open:</strong> when a new round’s matchups are ready, with its closing time.</li>
      <li><strong>Last call:</strong> about a day before a timed round closes, as a reminder to get votes in.</li>
      <li><strong>Champion:</strong> when the final is decided.</li>
    </ul>
    <p>Players choose round emails when they join and can turn them off on the bracket page. Hosts get them too, and can switch them off in <em>Host controls</em>.</p>
  </>},
  {id:'predictions',title:'Predictions',body:<p>Turn on predictions when you build a Vote together bracket, and players can call every matchup ahead of time. Later rounds are worth more, and a leaderboard keeps score. Calls can be changed until the first matchup closes, then they lock.</p>},
  {id:'reactions',title:'Reactions and comments',body:<p>Under each matchup, players can react with one of five quick reactions, like 🔥 Tough call or 😱 Robbery, and add an optional one-line comment. Comments stay hidden until voting on that matchup closes, so nobody sways the vote. The host can remove any comment.</p>},
  {id:'pictures',title:'Pictures',body:<p>During setup, tap <em>Find pictures</em> and we’ll look up each contender on Wikipedia. You can swap or remove any that miss. Pictures are credited to Wikipedia on each matchup. You can’t upload your own.</p>},
  {id:'visibility',title:'Public or unlisted',body:<>
    <p><strong>Unlisted</strong> is the default. Only people with the link can find it, which is right for friends and family.</p>
    <p><strong>Public</strong> brackets are listed on <Link className="inline-link" href="/brackets">Browse</Link> and can show up on Google. They’re made for creators and bigger audiences. You can switch either way at any time in <em>Host controls</em>.</p>
  </>},
  {id:'sharing',title:'Sharing the results',body:<p>When a champion is crowned, share the champion card, an image of the whole bracket, or the link. Each player also gets a scorecard showing how often they sided with the group, which they can share too.</p>},
  {id:'archive',title:'Archiving and deleting',body:<>
    <p><strong>Archive</strong> takes a bracket off your list and out of the public gallery, but its link keeps working. To bring it back, open it from the Archived list on your home page and tap <em>Restore it</em>.</p>
    <p><strong>Delete</strong> removes the bracket for good, with its players, votes and comments. Shared links stop working. You’ll be asked to confirm first.</p>
  </>},
];

/** The help page: how a bracket works, from setup to champion. Static and server-rendered. */
export default function Help(){
  return <div className="app">
    <header className="header"><div className="header-inner"><Link className="brand" href="/"><Flag size={21} aria-hidden="true"/><span>Bracket Nite</span></Link><nav aria-label="Main navigation"><Link className="nav-button" href="/brackets">Browse</Link><Link className="nav-button" href="/">My brackets</Link></nav></div></header>
    <main className="help-page"><p className="eyebrow">Help</p><h1>How Bracket Nite works.</h1><p className="lead">Everything you need to run a bracket with friends, from the first matchup to the champion.</p>
      <nav className="help-toc" aria-label="On this page"><ul>{topics.map(t=><li key={t.id}><a href={'#'+t.id}>{t.title}</a></li>)}</ul></nav>
      {topics.map(t=><section className="help-topic" id={t.id} key={t.id}><h2>{t.title}</h2>{t.body}</section>)}
      <p className="gallery-cta"><Link className="primary" href="/new">Make a bracket</Link></p>
    </main>
    <footer className="footer"><Link href="/">Bracket Nite</Link><span>A few favorites. One champion.</span><span className="footer-links"><Link className="footer-note" href="/brackets">Browse public brackets</Link></span></footer>
  </div>;
}
