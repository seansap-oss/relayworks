import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('atomic AI limits across orders, failures, and renewal',async()=>{
  delete process.env.TURSO_DATABASE_URL;
  process.env.RELAYWORKS_DB=join(mkdtempSync(join(tmpdir(),'rw-budget-')),'test.sqlite');
  const {reserve,finish,limits,drafts,BudgetError}=await import('../lib/budget.mjs');
  const {run,saveSetting}=await import('../lib/db.mjs');
  const cap=monthly=>saveSetting('ai',{monthly,provider:'Gemini'});
  const call=()=>reserve('Gemini',false,'A');
  await run('INSERT INTO orders(id,token,status,created_at,data) VALUES(?,?,?,?,?)',
    'A','private','pending','today',JSON.stringify({adCredits:2,adBudget:30}));
  await assert.rejects(call,BudgetError);
  await cap(10);
  await assert.rejects(call,BudgetError);
  await run("UPDATE orders SET status='paid' WHERE id='A'");
  const race=await Promise.allSettled(Array.from({length:8},call));
  const winners=race.filter(item=>item.status==='fulfilled');
  assert.equal(winners.length,1);
  await finish(winners[0].value,null,true);
  await assert.rejects(call,BudgetError);
  await cap(500);
  await finish(await call(),'first');
  await finish(await call(),'second');
  assert.equal((await limits()).used,30);
  assert.deepEqual((await drafts('A')).ads,['first','second']);
  await run("UPDATE ai_usage SET month='2000-01'");
  assert.equal((await limits()).used,0);
  await assert.rejects(call,BudgetError);
  await run("UPDATE orders SET data=json_set(data,'$.adCredits',3)");
  await assert.rejects(call,BudgetError);
  await cap(0);
  await assert.rejects(()=>reserve('OpenAI',true),BudgetError);
});
