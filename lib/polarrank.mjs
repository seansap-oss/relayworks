import { cache } from 'react';
import { marked } from 'marked';
import sanitize from 'sanitize-html';

const endpoint='https://polarrank.ai/api/integrations/nextjs-blog/articles';
export const validSlug=slug=>typeof slug==='string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}$/.test(slug);

async function read(suffix){
  const token=process.env.POLARRANK_READ_TOKEN;
  if(!token)return null;
  const response=await fetch(endpoint+suffix,{
    headers:{'X-API-Key':token},redirect:'error',signal:AbortSignal.timeout(8000),
    next:{revalidate:1800,tags:['polarrank']}
  });
  if(response.status===404)return null;
  if(!response.ok)throw new Error('PolarRank reader returned HTTP '+response.status);
  return response.json();
}

function published(post){
  return validSlug(post?.slug)&&typeof post.title==='string'&&post.title.trim()&&
    post.published!==false&&(!post.status||['published','live'].includes(String(post.status).toLowerCase()));
}

export async function listArticles(page){
  const result=await read('?page='+page+'&limit=12');
  if(!result)return {posts:[],more:false};
  const data=result.data??result;
  const rows=Array.isArray(data)?data:data.articles??data.items;
  if(!Array.isArray(rows))throw new Error('Unexpected PolarRank article list format');
  const pagination=result.pagination??data.pagination??result.meta??data;
  const pages=pagination.totalPages??pagination.total_pages;
  const more=pagination.hasNextPage??pagination.hasMore??(pages!=null?page<pages:rows.length===12);
  return {posts:rows.filter(published),more};
}

export const article=cache(async slug=>{
  if(!validSlug(slug))return null;
  const result=await read('/'+encodeURIComponent(slug));
  const data=result?.data??result;
  const post=data?.article??data;
  if(!published(post)||post.slug!==slug)return null;
  const markdown=post.markdown||post.contentMarkdown||post.content_markdown||post.content||'';
  const raw=post.html||post.contentHtml||post.content_html||marked.parse(markdown);
  const html=sanitize(raw,{
    allowedTags:[...sanitize.defaults.allowedTags,'img'],
    allowedAttributes:{a:['href','title'],img:['src','alt','title']},
    allowedSchemes:['https','http','mailto'],allowProtocolRelative:false,
    allowedSchemesByTag:{img:['https']},
    transformTags:{a:sanitize.simpleTransform('a',{rel:'noopener noreferrer'})}
  });
  if(!html.trim())return null;
  return {title:post.title,description:post.metaDescription||post.meta_description||post.excerpt,html};
});
