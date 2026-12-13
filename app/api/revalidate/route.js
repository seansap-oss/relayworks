import { revalidateTag } from 'next/cache';
import { integrationValue } from '../../../lib/integrations.mjs';
import { same } from '../../../lib/security.mjs';
import { validSlug } from '../../../lib/polarrank.mjs';

export async function POST(request){
  const secret=await integrationValue('POLARRANK_REVALIDATE_SECRET');
  if(!secret||!same(request.headers.get('authorization'),'Bearer '+secret)){
    return new Response(null,{status:401});
  }
  const body=await request.json().catch(()=>null);
  if(body?.event==='test')return Response.json({ok:true});
  if(!['publish','update'].includes(body?.event)||!validSlug(body.slug)){
    return new Response(null,{status:400});
  }
  revalidateTag('polarrank',{expire:0});
  return Response.json({ok:true});
}
