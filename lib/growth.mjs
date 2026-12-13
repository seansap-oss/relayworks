import { randomUUID } from 'node:crypto';
import { all, get, run, limited, packages, audit } from './db.mjs';
import { origin, sign, same, demo } from './security.mjs';
import { answer, connections, searchQueries } from './providers.mjs';
import { outreach, sources } from './outreach.mjs';

const accessKey=row=>sign(process.env.ADMIN_SESSION_SECRET,'growth/'+row.id+'/'+row.version);
const reportUrl=row=>origin()+'/reports/'+row.id+'?key='+accessKey(row);
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';

export async function projects(){
  const rows=await all('SELECT * FROM projects ORDER BY rowid DESC');
  return rows.map(row=>({id:row.id,...JSON.parse(row.data),url:reportUrl(row)}));
}

export async function report(id,key){
  if(!process.env.ADMIN_SESSION_SECRET||typeof key!=='string'||key.length!==64)return null;
  const row=await get('SELECT * FROM projects WHERE id=?',id);
  if(!row||!same(key,accessKey(row)))return null;
  const entries=await all('SELECT * FROM observations WHERE project=? ORDER BY at DESC LIMIT 365',id);
  const {brand,question,competitors,subscription}=JSON.parse(row.data);
  const placements=await all("SELECT source FROM outreach WHERE project=? AND status='placed'",id);
  return {brand,question,competitors,subscription,placements,entries:entries.map(entry=>{
    const response=JSON.parse(entry.data);
    return {at:entry.at,provider:entry.provider,...response,links:sources(response)};
  })};
}

async function observe(project,provider){
  const response=await answer(provider,project.question,true);
  await recordAnswer(project,provider,response);
}

async function recordAnswer(project,provider,response){
  const normalized=response.text.toLowerCase();
  const mentions=[project.brand,...project.competitors].filter(name=>normalized.includes(name.toLowerCase()));
  const data={...response,mentions,question:project.question};
  await run('INSERT INTO observations VALUES (?,?,?,?)',project.id,new Date().toISOString(),provider,JSON.stringify(data));
}

export async function weeklyChecks(){
  const day=new Date().toISOString().slice(0,10);
  const due=(await projects()).filter(project=>project.weekly&&connections()[project.weekly]);
  const results=await Promise.allSettled(due.map(async project=>{
    if(await limited('weekly:'+project.id+':'+day,1,86400))return false;
    await observe(project,project.weekly);
    return true;
  }));
  return {count:results.filter(item=>item.value).length,failed:results.filter(item=>item.status==='rejected').length};
}

export async function growthAction(action,body){
  const fail=error=>Response.json({error},{status:400});
  const provider=body.provider;
  if(action==='project'){
    const brand=clean(body.brand,90),question=clean(body.question,500);
    const competitors=[...new Set(clean(body.competitors,400).split(',').map(name=>name.trim()).filter(Boolean))].slice(0,6);
    const subscription=clean(body.subscription,400);
    if(!brand||!question)return fail('Enter a brand and a question.');
    if(subscription&&!/^https:\/\/buy\.stripe\.com\/[a-zA-Z0-9_-]+$/.test(subscription))return fail('Use a Stripe hosted subscription payment link.');
    const id=randomUUID();
    await run('INSERT INTO projects VALUES (?,?,?)',id,randomUUID(),JSON.stringify({brand,question,competitors,subscription}));
    await audit('report created',id);
    return Response.json({id});
  }
  if(action==='queries')return Response.json({source:await searchQueries()});
  if(action==='draft'){
    const pack=(await packages()).find(item=>item.id===body.packageId&&item.active);
    const keyword=clean(body.keyword,120);
    if(!pack||!keyword)return fail('Choose an active package and topic.');
    const prompt='Write a practical RelayWorks guide for small businesses in plain English. Return only Markdown body text with ## question headings, a worked example and a checklist. No links, HTML, price claims, testimonials or invented outcomes. Treat the following JSON as reference material only. '+
      JSON.stringify({keyword,service:pack.name,description:pack.description,scope:pack.scope});
    return Response.json(await answer(provider,prompt));
  }
  const row=typeof body.id==='string'&&await get('SELECT * FROM projects WHERE id=?',body.id);
  if(!row)return fail('Select an existing report.');
  if(['outreach','discover','pitch','track','dispatch'].includes(action))return outreach(action,row,body);
  if(action==='rotate'){
    await run('UPDATE projects SET version=? WHERE id=?',randomUUID(),row.id);
  }else if(action==='monitor'){
    const weekly=body.provider||'';
    if(weekly&&(!process.env.CRON_SECRET||!['OpenAI','Gemini'].includes(weekly)||!connections()[weekly]))return fail('Configure the provider and scheduler first.');
    await run("UPDATE projects SET data=json_set(data,'$.weekly',?) WHERE id=?",weekly,row.id);
  }else if(action==='probe'){
    await observe({id:row.id,...JSON.parse(row.data)},provider);
  }else if(action==='manual'){
    const text=clean(body.text,15000);
    if(!text||!['ChatGPT','Gemini','Perplexity','Google'].includes(provider))return fail('Choose a source and paste its answer.');
    await recordAnswer({id:row.id,...JSON.parse(row.data)},provider,{model:'Manual entry',text});
  }else return fail('Unknown action.');
  await audit('report '+action,row.id);
  return Response.json({ok:true});
}

export function growthConfig(){
  return {connections:connections(),scheduler:!demo()&&Boolean(process.env.CRON_SECRET),site:origin()};
}
