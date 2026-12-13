import {randomUUID} from 'node:crypto';
import {get,all,run,setting} from './db.mjs';

export const models={Groq:'openai/gpt-oss-20b',Gemini:'gemini-3.1-flash-lite',OpenAI:'gpt-5-mini',Grok:'grok-4.7'};
export class BudgetError extends Error {}
const month=()=>new Date().toISOString().slice(0,7);
export async function limits(){
  const period=month();
  const usage=await get('SELECT coalesce(sum(cents),0) AS used,count(*) AS attempts FROM ai_usage WHERE month=?',period);
  const rows=await all('SELECT provider,sum(cents) AS used FROM ai_usage WHERE month=? GROUP BY provider',period);
  return {...await setting('ai'),...usage,period,byProvider:Object.fromEntries(rows.map(row=>[row.provider,row.used]))};
}

export function aiSettings(body){
  const valid=n=>Number.isInteger(n)&&n>=0&&n<=100000;
  if(body.caps!==undefined){
    const provider=Object.hasOwn(body.caps||{},'Groq')?'Groq':'Grok';
    const primary=body.caps?.[provider],Gemini=body.caps?.Gemini;
    if(!valid(primary)||!valid(Gemini)||primary+Gemini>100000)return null;
    return {provider,monthly:primary+Gemini,caps:{[provider]:primary,Gemini}};
  }
  return valid(body.monthly)&&Object.hasOwn(models,body.provider)?{provider:body.provider,monthly:body.monthly}:null;
}

// Fixed USD-cent reserves, never refunded on ambiguous provider errors.
// A single conditional INSERT serializes competing requests across instances.
export async function reserve(provider,search,purchase=null,backup=false){
  if(!Object.hasOwn(models,provider)||(backup&&provider!=='Gemini'))throw new BudgetError('Invalid provider.');
  const id=randomUUID();
  const cents=purchase?10:search?50:20;
  const period=month();
  const added=await run(`INSERT INTO ai_usage
    SELECT ?,?,?,?,?,'pending',NULL,? FROM settings s WHERE s.id='ai'
    AND (SELECT coalesce(sum(cents),0) FROM ai_usage WHERE month=?)+? <= json_extract(s.data,'$.monthly')
    AND (json_extract(s.data,'$.caps') IS NULL OR
      (SELECT coalesce(sum(cents),0) FROM ai_usage WHERE month=? AND provider=?)+? <= coalesce(json_extract(s.data,?),0))
    AND (?=0 OR (json_extract(s.data,'$.provider') IN ('Grok','Groq') AND json_extract(s.data,'$.caps.Gemini')>0))
    AND (? IS NULL OR ((json_extract(s.data,'$.provider')=? OR ?=1) AND EXISTS (
      SELECT 1 FROM orders o WHERE o.id=? AND o.status='paid'
      AND (SELECT coalesce(sum(cents),0) FROM ai_usage WHERE purchase=o.id)+? <= json_extract(o.data,'$.adBudget')
      AND (SELECT count(*) FROM ai_usage WHERE purchase=o.id AND status!='failed') < json_extract(o.data,'$.adCredits')
    )))`,id,period,purchase,cents,provider,Date.now(),period,cents,
      period,provider,cents,'$.caps.'+provider,Number(backup),purchase,provider,Number(backup),purchase,cents);
  if(!added)throw new BudgetError('AI allowance unavailable. Check the order credits and monthly spending limit.');
  return id;
}
export async function finish(id,copy=null,failed=false){
  await run("UPDATE ai_usage SET status=?,copy=? WHERE id=? AND status='pending'",failed?'failed':'done',copy,id);
}
export async function drafts(purchase){
  // Recover after a terminated worker. Keep its budget reservation.
  await run("UPDATE ai_usage SET status='failed' WHERE purchase=? AND status='pending' AND created<?",purchase,Date.now()-120000);
  const rows=await all("SELECT copy FROM ai_usage WHERE purchase=? AND status!='failed' ORDER BY created",purchase);
  return {ads:rows.map(r=>r.copy).filter(Boolean),inProgress:rows.some(r=>!r.copy)};
}
