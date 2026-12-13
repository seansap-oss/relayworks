import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('Grok first, Gemini fallback with separate atomic limits and order credits',async t=>{
  delete process.env.TURSO_DATABASE_URL;
  process.env.RELAYWORKS_DB=join(mkdtempSync(join(tmpdir(),'rw-routing-')),'test.sqlite');
  process.env.DEMO_MODE='0';
  process.env.XAI_API_KEY='mock-grok';
  process.env.GEMINI_API_KEY='mock-gemini';
  const {models,aiSettings,reserve,limits,BudgetError}=await import('../lib/budget.mjs');
  process.env.GEMINI_MODEL=models.Gemini;
  const {run,saveSetting}=await import('../lib/db.mjs');
  const {answer,checkGrok}=await import('../lib/providers.mjs');
  const cap=(Grok,Gemini)=>saveSetting('ai',aiSettings({caps:{Grok,Gemini}}));
  assert.deepEqual(aiSettings({caps:{Grok:1000,Gemini:500}}),{provider:'Grok',monthly:1500,caps:{Grok:1000,Gemini:500}});
  assert.equal(aiSettings({caps:{Grok:-1,Gemini:500}}),null);
  let blocked=false;
  let modelStatus=200;
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url==='https://api.x.ai/v1/models'){
      assert.equal(options.headers.Authorization,'Bearer mock-grok');
      assert.equal(options.body,undefined);
      return Response.json({data:[{id:models.Grok}],message:'never display mock-grok'},{status:modelStatus});
    }
    const grok=url.startsWith('https://api.x.ai/');
    calls.push(grok?'Grok':'Gemini');
    if(grok&&blocked)return Response.json({},{status:blocked});
    return Response.json(grok?{output:[{content:[{type:'output_text',text:'draft'}]}]}:
      {candidates:[{content:{parts:[{text:'fallback'}]}}]});
  });
  process.env.XAI_API_KEY='gsk_fixture';
  assert.match(await checkGrok(),/Groq key/);
  assert.equal(globalThis.fetch.mock.callCount(),0);
  process.env.XAI_API_KEY='mock-grok';
  assert.equal(await checkGrok(),null);
  modelStatus=403;
  const problem=await checkGrok();
  assert.match(problem,/403/);
  assert.doesNotMatch(problem,/mock-grok/);
  await cap(20,20);
  const race=await Promise.allSettled(Array.from({length:6},()=>answer('Grok','draft')));
  assert.equal(race.filter(row=>row.status==='fulfilled').length,2);
  assert.deepEqual(calls.sort(),['Gemini','Grok']);
  assert.deepEqual((await limits()).byProvider,{Grok:20,Gemini:20});
  await assert.rejects(reserve('OpenAI',false),BudgetError);
  await cap(1000,500);
  assert.equal((await answer('Grok','draft')).model,models.Grok);
  blocked=400;
  assert.equal((await answer('Grok','rejected draft')).model,models.Gemini);
  blocked=403;
  assert.equal((await answer('Grok','staff draft')).model,models.Gemini);
  blocked=429;
  await run('INSERT INTO orders(id,token,status,created_at,data) VALUES(?,?,?,?,?)',
    'X','test','paid','today',JSON.stringify({adCredits:1,adBudget:20}));
  assert.equal((await answer('Grok','draft',false,'X')).model,models.Gemini);
  assert.deepEqual(calls.slice(-2),['Grok','Gemini']);
  await assert.rejects(answer('Grok','draft',false,'X'),BudgetError);
  await assert.rejects(answer('Grok','observation',true),/429/);
  await cap(0,0);
  await assert.rejects(answer('Grok','draft'),BudgetError);
});

test('misplaced Groq credential routes only to Groq and respects the Gemini cap',async t=>{
  delete process.env.TURSO_DATABASE_URL;
  process.env.RELAYWORKS_DB=join(mkdtempSync(join(tmpdir(),'rw-groq-')),'test.sqlite');
  process.env.DEMO_MODE='0';
  process.env.GEMINI_API_KEY='mock-gemini';
  const {models,aiSettings}=await import('../lib/budget.mjs');
  process.env.GEMINI_MODEL=models.Gemini;
  const {saveSetting,run}=await import('../lib/db.mjs');
  await run("UPDATE ai_usage SET month='2000-01'");
  const {withCredentials,integrationStatus,credentials}=await import('../lib/integrations.mjs');
  const {answer,checkGroq,checkGrok}=await import('../lib/providers.mjs');
  process.env.XAI_API_KEY='gsk_testonly';
  delete process.env.GROQ_API_KEY;
  await saveSetting('ai',aiSettings({caps:{Groq:20,Gemini:500}}));
  const urls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    urls.push(url);
    if(url.startsWith('https://api.groq.com/')){
      assert.equal(options.headers.Authorization,'Bearer gsk_testonly');
      if(url.endsWith('/models'))return Response.json({data:[{id:models.Groq}]});
      assert.equal(JSON.parse(options.body).model,models.Groq);
      return Response.json({choices:[{message:{content:'draft'}}]});
    }
    assert.ok(url.startsWith('https://generativelanguage.googleapis.com/'));
    assert.equal(options.headers.Authorization,undefined);
    return Response.json({candidates:[{content:{parts:[{text:'backup'}]}}]});
  });
  await withCredentials(async()=>{
    assert.equal(credentials().XAI_API_KEY,undefined);
    assert.equal(integrationStatus().groups.Groq.legacy,true);
    assert.match(await checkGrok(),/Save a Grok/);
    assert.equal(await checkGroq(),null);
    assert.equal((await answer('Groq','first')).text,'draft');
    assert.equal((await answer('Groq','next')).text,'backup');
    assert.equal(urls.length,3);
  });
});
