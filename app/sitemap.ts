import type {MetadataRoute} from 'next';
import {SITE} from '@/lib/brackets';
import {store} from '@/lib/store';

export const revalidate=3600;

export default async function sitemap():Promise<MetadataRoute.Sitemap>{
  const brackets=await store().publicBrackets(1000).catch(()=>[]);
  return [
    {url:SITE,changeFrequency:'weekly',priority:1},
    {url:SITE+'/brackets',changeFrequency:'daily',priority:.8},
    {url:SITE+'/lists',changeFrequency:'weekly',priority:.7},
    {url:SITE+'/new',changeFrequency:'monthly',priority:.6},
    {url:SITE+'/help',changeFrequency:'monthly',priority:.5},
    ...brackets.map(b=>({url:`${SITE}/b/${b.slug}`,lastModified:new Date(b.created),changeFrequency:'daily' as const,priority:.5})),
  ];
}
