import {png,preview} from '@/lib/cards';

export const alt='Bracket Nite: settle it with a bracket';
export const size={width:1200,height:630};
export const contentType='image/png';

/** Preview for the home page and anything without its own: the sample holiday matchup. */
export default function Image(){
  const entries=[{id:'a',name:'Home Alone',watched:false,tag:'The family classic'},{id:'b',name:'Elf',watched:false,tag:'The crowd favorite'}];
  return png(preview({title:'Settle it with a bracket.',mode:'group',watch:false,status:'active',entries,order:['a','b'],matches:[{id:'0-0',round:0,index:0,a:'a',b:'b',winner:null,closed:false,bye:false}]}),size.width,size.height);
}
