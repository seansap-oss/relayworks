import { notFound } from 'next/navigation';
import { article } from '../../../lib/polarrank.mjs';
import { origin } from '../../../lib/security.mjs';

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
  return <>
    <a href="/blog">All IT guides</a>
    <article><h1>{post.title}</h1><div dangerouslySetInnerHTML={{__html:post.html}}/></article>
    <nav><a href="/#services">Explore RelayWorks services</a></nav>
  </>;
}
