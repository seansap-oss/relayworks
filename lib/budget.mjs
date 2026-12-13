import {randomUUID} from 'node:crypto';
import {get,all,run,setting} from './db.mjs';

export const models={Gemini:'gemini-3.1-flash-lite',OpenAI:'gpt-5-mini',Grok:'grok-4.7'};
export class BudgetError extends Error {}
const month=()=>new Date().toISOString().slice(0,7);
export async function limits(){
  const period=month();
  const usage=await get('SELECT coalesce(sum(cents),0) AS used,count(*) AS attempts FROM ai_usage WHERE month=?',period);
  return {...await setting('ai'),...usage,period};
}

// Fixed USD-cent reserves, never refunded on ambiguous provider errors.
// A single conditional INSERT serializes competing requests across instances.
export async function reserve(provider,search,purchase=null){
  const id=randomUUID();
  const cents=purchase?10:search?50:20;
  const period=month();
  const added=await run(`INSERT INTO ai_usage
    SELECT ?,?,?,?,?,'pending',NULL,? FROM settings s WHERE s.id='ai'
    AND (SELECT coalesce(sum(cents),0) FROM ai_usage WHERE month=?)+? <= json_extract(s.data,'$.monthly')
    AND (? IS NULL OR (json_extract(s.data,'$.provider')=? AND EXISTS (
      SELECT 1 FROM orders o WHERE o.id=? AND o.status='paid'
      AND (SELECT coalesce(sum(cents),0) FROM ai_usage WHERE purchase=o.id)+? <= json_extract(o.data,'$.adBudget')
      AND (SELECT count(*) FROM ai_usage WHERE purchase=o.id AND status!='failed') < json_extract(o.data,'$.adCredits')
    )))`,id,period,purchase,cents,provider,Date.now(),period,cents,purchase,provider,purchase,cents);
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
