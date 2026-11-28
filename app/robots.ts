import type {MetadataRoute} from 'next';
import {SITE} from '@/lib/brackets';

/** Unlisted brackets carry their own noindex tag; this only keeps crawlers out of the API. */
export default function robots():MetadataRoute.Robots{
  return {rules:{userAgent:'*',allow:'/',disallow:['/api/','/admin']},sitemap:SITE+'/sitemap.xml'};
}
