import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pickPicture,wikimediaUrl} from '../lib/wiki';

const thumb=(file:string)=>({source:`https://upload.wikimedia.org/wikipedia/en/${file}?utm_source=en.wikipedia.org&utm_campaign=api`,width:250,height:371});
test('the best-ranked article with a picture wins, whatever order Wikipedia lists them in',()=>{
 const body={query:{pages:{
  '44746663':{title:"Elf: Buddy's Musical Christmas",index:2,thumbnail:thumb('0/0c/Elf-_Buddy%27s_Musical_Christmas.jpg')},
  '448735':{title:'Elf (film)',index:1,thumbnail:thumb('d/df/Elf_movie.jpg')},
  '1707288':{title:'Elf Bowling',index:3,thumbnail:thumb('a/a0/Elf_Bowling.jpg')},
 }}};
 assert.deepEqual(pickPicture(body),{url:'https://upload.wikimedia.org/wikipedia/en/d/df/Elf_movie.jpg',page:'Elf (film)'});
 assert.equal(pickPicture({query:{pages:{'1':{title:'No picture',index:1}}}}),null);
 assert.equal(pickPicture({}),null);
});
test('only pictures on Wikimedia’s own image host are accepted',()=>{
 assert.equal(wikimediaUrl('https://upload.wikimedia.org/a/b.jpg?x=1#y'),'https://upload.wikimedia.org/a/b.jpg');
 for(const bad of ['http://upload.wikimedia.org/a.jpg','https://upload.wikimedia.org.evil.example/a.jpg','https://evil.example/upload.wikimedia.org/a.jpg','javascript:alert(1)','',null,42])assert.equal(wikimediaUrl(bad),null);
 assert.equal(pickPicture({query:{pages:{'1':{title:'Elsewhere',index:1,thumbnail:{source:'https://evil.example/a.jpg'}}}}}),null);
});
