import { notFound } from 'next/navigation';
import { article } from '../../../lib/polarrank.mjs';
import { origin } from '../../../lib/security.mjs';
import { packages, setting, storageAvailable } from '../../../lib/db.mjs';
import { money, packageLink } from '../../../lib/catalog.mjs';
import { publishedGuides } from '../../../lib/guides.mjs';

export async function generateMetadata({params}){
  const {slug}=await params;
  const post=await article(slug);
  if(!post)notFound();
  const url=origin()+'/blog/'+slug;
  return {title:post.title+' | RelayWorks',description:post.description,
    alternates:{canonical:url},openGraph:{type:'article',title:post.title,url}};
}

export default async function Guide({params}){
  const post=await article((await params).slug);
  if(!post)notFound();
  const related=(await publishedGuides()).filter(item=>item.slug!==post.slug).slice(0,3);
  const pack=post.packageId&&storageAvailable()&&(await packages()).find(item=>item.active&&item.id===post.packageId);
  const currency=pack&&((await setting('storefront')).currency||'INR');
  const amount=pack&&pack.prices[currency];
  const structured={'@context':'https://schema.org','@type':'Article',headline:post.title,
    description:post.description,publisher:{'@type':'Organization',name:'RelayWorks',url:origin()}};
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structured).replaceAll('<','\\u003c')}}/>
    <a href="/blog">All IT guides</a>
    <article><h1>{post.title}</h1><div dangerouslySetInnerHTML={{__html:post.html}}/></article>
    {pack&&<aside className="guide-service">
      <strong>{pack.name}</strong><p>{pack.description}</p>
      <a className="btn primary" href={packageLink(pack.id,currency)+'&guide='+post.slug}>
        {pack.term==='quote'?'Request a quote':amount?'Buy now · '+money(amount,currency):'View pricing'}
      </a>
    </aside>}
    {!!related.length&&<><h2>Related guides</h2>{related.map(item=><p key={item.slug}><a href={'/blog/'+item.slug}>{item.title}</a></p>)}</>}
    <nav><a href="/#services">Explore RelayWorks services</a></nav>
  </>;
}
