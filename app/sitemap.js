import { listArticles } from '../lib/polarrank.mjs';
import { origin } from '../lib/security.mjs';

export const dynamic='force-dynamic';
export default async function sitemap(){
  const site=origin();
  const urls=new Set([site+'/']);
  try {
    for(let page=1;page<=100;page++){
      const {posts,more}=await listArticles(page);
      if(!posts.length)break;
      urls.add(site+'/blog');
      const previous=urls.size;
      for(const post of posts)urls.add(site+'/blog/'+post.slug);
      if(!more||urls.size===previous)break;
    }
  } catch(error){
    console.error('Blog sitemap unavailable',error.message);
  }
  return [...urls].map(url=>({url}));
}
