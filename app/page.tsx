import {redirect} from 'next/navigation';
import BracketApp from './ui';

export default async function Home({searchParams}:{searchParams:Promise<{b?:string}>}){
  // Links shared before brackets had their own pages.
  const {b}=await searchParams;
  if(b)redirect('/b/'+encodeURIComponent(b));
  return <BracketApp view="home"/>;
}
