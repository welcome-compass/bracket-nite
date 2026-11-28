import type {Metadata} from 'next';
import {Analytics} from '@vercel/analytics/next';
import {SITE} from '@/lib/brackets';
import './globals.css';

const description='Turn your favorite movies, songs, snacks and everything else into a bracket. Vote with friends from anywhere and crown a champion.';
export const metadata:Metadata={
  metadataBase:new URL(SITE),
  title:{default:'Bracket Nite: settle it with a bracket',template:'%s · Bracket Nite'},
  description,
  referrer:'strict-origin-when-cross-origin',
  icons:{icon:'/favicon.svg'},
  openGraph:{siteName:'Bracket Nite',type:'website',title:'Bracket Nite: settle it with a bracket',description},
  twitter:{card:'summary_large_image'},
};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}<Analytics/></body></html>}
