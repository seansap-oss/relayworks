import { notFound } from 'next/navigation';
import { listArticles } from '../../lib/polarrank.mjs';
import { origin } from '../../lib/security.mjs';

const pageUrl=page=>'/blog'+(page>1?'?page='+page:'');
export async function generateMetadata({searchParams}){
  const page=Number((await searchParams).page||1);
  return {title:'IT guides | RelayWorks',alternates:{canonical:origin()+pageUrl(page)}};
}

export default async function Blog({searchParams}){
  const page=Number((await searchParams).page||1);
  if(!Number.isSafeInteger(page)||page<1||page>10000)notFound();
  const {posts,more}=await listArticles(page);
  if(!posts.length)notFound();
  return <>
    <h1>IT guides</h1>
    {posts.map(post=><article key={post.slug}>
      <h2><a href={'/blog/'+post.slug}>{post.title}</a></h2>
      <p>{post.excerpt||post.metaDescription||post.meta_description}</p>
    </article>)}
    <nav>{page>1&&<a href={pageUrl(page-1)}>Newer guides</a>}
      {more&&<a href={pageUrl(page+1)}>Older guides</a>}</nav>
  </>;
}
