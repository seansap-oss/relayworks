import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Gemini settings stay private and the connection check never generates content',async t=>{
  delete process.env.TURSO_DATABASE_URL;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  process.env.RELAYWORKS_DB=join(mkdtempSync(join(tmpdir(),'rw-settings-')),'test.sqlite');
  process.env.INTEGRATION_ENCRYPTION_KEY=randomBytes(32).toString('hex');
  const {withCredentials,integrationStatus,updateIntegration}=await import('../lib/integrations.mjs');
  const {checkGemini}=await import('../lib/providers.mjs');
  const {models}=await import('../lib/budget.mjs');
  const key='fixture-only';
  let status=200;
  const fetch=t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/'+models.Gemini);
    assert.equal(options.headers['x-goog-api-key'],key);
    assert.equal(options.body,undefined);
    return Response.json({name:'models/'+models.Gemini},{status});
  });
  await withCredentials(async()=>{
    assert.match(await checkGemini(),/Save a Gemini/);
    assert.equal(fetch.mock.callCount(),0);
    const result=await updateIntegration({group:'Gemini',revision:0,fields:{GEMINI_API_KEY:key,GEMINI_MODEL:models.Gemini}});
    assert.equal(result.status,200);
  });
  await withCredentials(async()=>{
    assert.ok(!JSON.stringify(integrationStatus()).includes(key));
    assert.equal(await checkGemini(),null);
    status=403;
    assert.match(await checkGemini(),/Google rejected/);
    status=429;
    assert.match(await checkGemini(),/rate limit/);
  });
});
