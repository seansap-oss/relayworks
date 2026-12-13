import { same, demo } from '../../../lib/security.mjs';
import { weeklyChecks } from '../../../lib/growth.mjs';

export const maxDuration=60;
export async function GET(request){
  const secret=process.env.CRON_SECRET;
  if(!secret||demo())return new Response(null,{status:204});
  if(!same(request.headers.get('authorization'),'Bearer '+secret)){
    return new Response(null,{status:401});
  }
  return Response.json(await weeklyChecks(),{headers:{'Cache-Control':'no-store'}});
}
