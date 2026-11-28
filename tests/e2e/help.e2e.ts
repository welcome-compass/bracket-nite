/** The help page renders on its own and the rest of the site links to it. Needs the dev server, as in api.e2e.ts. */
import {test} from 'node:test';
import assert from 'node:assert/strict';

const BASE=process.env.E2E_URL||'http://localhost:3000';
const page=async(path:string)=>{const r=await fetch(BASE+path);return {status:r.status,html:await r.text()};};

test('the help page answers the common questions',async()=>{
 const {status,html}=await page('/help');
 assert.equal(status,200);
 assert.match(html,/<title>How it works · Bracket Nite<\/title>/);
 for(const heading of ['Getting started','Two ways to play','Who picks the contenders?','Rounds and timing','Inviting people and joining late','Emails','Public or unlisted','Archiving and deleting'])
  assert.ok(html.includes(heading),'missing section: '+heading);
 assert.match(html,/href="#timing"/);
 assert.match(html,/Sign in to vote/);
 assert.match(html,/href="\/lists"/);
});

test('the gallery and the sitemap point to the help page',async()=>{
 assert.match((await page('/brackets')).html,/href="\/help"/);
 assert.match((await page('/sitemap.xml')).html,/\/help<\/loc>/);
});
