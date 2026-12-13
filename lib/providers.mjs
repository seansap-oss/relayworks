import { setting } from './db.mjs';
import {reserve,finish,models,BudgetError} from './budget.mjs';
import { credentials } from './integrations.mjs';
import { sign } from 'node:crypto';
import { demo } from './security.mjs';

export function connections(){
  const env=credentials();
  return {
    Groq:!demo()&&Boolean(env.GROQ_API_KEY?.startsWith('gsk_')),
    Grok:!demo()&&Boolean(env.XAI_API_KEY)&&!env.XAI_API_KEY.startsWith('gsk_'),
    OpenAI:!demo()&&Boolean(env.OPENAI_API_KEY&&env.OPENAI_MODEL),
    Gemini:!demo()&&Boolean(env.GEMINI_API_KEY&&env.GEMINI_MODEL),
    Google:!demo()&&Boolean(env.GSC_SERVICE_ACCOUNT&&env.GSC_SITE_URL)
  };
}

async function post(url,body,headers={}){
  const form=body instanceof URLSearchParams;
  const response=await fetch(url,{
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{'Content-Type':form?'application/x-www-form-urlencoded':'application/json',...headers},
    body:form?body:JSON.stringify(body)
  });
  if(!response.ok)throw Object.assign(new Error('Provider returned HTTP '+response.status),{status:response.status});
  return response.json();
}

// Keep provider-specific measurements and explicit Gemini requests on their chosen model.
export async function answer(provider,prompt,search=false,purchase=null){
  if(!['Groq','Grok'].includes(provider)||search)return attempt(provider,prompt,search,purchase);
  const ai=await setting('ai');
  if(!ai.caps?.Gemini||ai.provider!==provider)return attempt(provider,prompt,false,purchase);
  try{
    return await attempt(provider,prompt,false,purchase);
  }catch(error){
    // Never retry an ambiguous network failure or a successful but incomplete response.
    if(!(error instanceof BudgetError)&&![400,401,402,403,429,502,503,504].includes(error.status))throw error;
    return attempt('Gemini',prompt,false,purchase,true);
  }
}

async function attempt(provider,prompt,search,purchase,backup=false){
  if(!Object.hasOwn(models,provider)||!connections()[provider])throw new BudgetError('AI provider unavailable.');
  const model=models[provider];
  if(!['Groq','Grok'].includes(provider)&&credentials()[provider.toUpperCase()+'_MODEL']!==model)throw new BudgetError('Update the model under AI & API settings.');
  if(Buffer.byteLength(prompt)>(purchase?4096:16000)||purchase&&search)throw new BudgetError('Unsupported AI request.');
  const web=provider==='OpenAI'&&search;
  const id=await reserve(provider,web,purchase,backup);
  try{
    const result=await generate(provider,model,prompt,web,purchase?1024:3000);
    await finish(id,purchase?result.text:null);
    return result;
  }catch(error){
    await finish(id,null,true);
    throw error;
  }
}

async function generate(provider,model,prompt,search,maxTokens){
  let text;
  let citations=[];
  if(provider==='Groq'){
    const result=await post('https://api.groq.com/openai/v1/chat/completions',{
      model,messages:[{role:'user',content:prompt}],reasoning_effort:'low',
      max_completion_tokens:maxTokens
    },{Authorization:'Bearer '+credentials().GROQ_API_KEY});
    if(result.choices?.[0]?.finish_reason==='length')throw new Error('Incomplete output');
    text=result.choices?.[0]?.message?.content;
  }else if(provider!=='Gemini'){
    const grok=provider==='Grok';
    const result=await post(grok?'https://api.x.ai/v1/responses':'https://api.openai.com/v1/responses',{
      model,input:prompt,store:false,max_output_tokens:maxTokens,reasoning:{effort:'low'},
      ...(search?{tools:[{type:'web_search'}],max_tool_calls:1}:{})
    },{Authorization:'Bearer '+(grok?credentials().XAI_API_KEY:credentials().OPENAI_API_KEY)});
    if(result.status==='incomplete')throw new Error('Incomplete output');
    text=result.output?.flatMap(item=>item.content||[]).filter(part=>part.type==='output_text').map(part=>part.text).join('\n');
    citations=result.output?.flatMap(item=>item.content||[]).flatMap(part=>part.annotations||[])
      .filter(note=>note.type==='url_citation').map(note=>note.url)||[];
  }else{
    const result=await post('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
      contents:[{parts:[{text:prompt}]}],generationConfig:{maxOutputTokens:maxTokens,thinkingConfig:{thinkingLevel:'minimal'}}
    },{'x-goog-api-key':credentials().GEMINI_API_KEY});
    if(result.candidates?.[0]?.finishReason==='MAX_TOKENS')throw new Error('Incomplete output');
    text=result.candidates?.[0]?.content?.parts?.filter(part=>!part.thought).map(part=>part.text).join('\n');
    citations=result.candidates?.[0]?.groundingMetadata?.groundingChunks?.map(chunk=>chunk.web?.uri).filter(Boolean)||[];
  }
  if(!text?.trim())throw new Error('Empty answer');
  return {text:text.trim().slice(0,15000),model,citations};
}

async function searchConsole(){
  if(!connections().Google)throw new Error('Search Console unavailable');
  const account=JSON.parse(credentials().GSC_SERVICE_ACCOUNT);
  const issued=Math.floor(Date.now()/1000);
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const audience='https://oauth2.googleapis.com/token';
  const claims={iss:account.client_email,scope:'https://www.googleapis.com/auth/webmasters.readonly',
    aud:audience,iat:issued,exp:issued+3600};
  const message=encode({alg:'RS256',typ:'JWT'})+'.'+encode(claims);
  const signature=sign('RSA-SHA256',Buffer.from(message),account.private_key).toString('base64url');
  const auth=await post(audience,new URLSearchParams({
    grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:message+'.'+signature
  }));
  const site=encodeURIComponent(credentials().GSC_SITE_URL);
  return filters=>post('https://www.googleapis.com/webmasters/v3/sites/'+site+'/searchAnalytics/query',
    filters,{Authorization:'Bearer '+auth.access_token});
}

const date=days=>new Date(Date.now()-days*86400000).toISOString().slice(0,10);

export async function searchQueries(){
  const query=await searchConsole();
  const result=await query({startDate:date(30),endDate:date(3),dimensions:['query'],rowLimit:500});
  return (result.rows||[]).map(row=>[row.keys[0],row.clicks,row.impressions].join('\t')).join('\n');
}

export async function searchPerformance(){
  const query=await searchConsole();
  return Promise.all([0,28].map(async offset=>{
    const range={startDate:date(30+offset),endDate:date(3+offset)};
    const result=await query(range);
    return {...range,metrics:result.rows?.[0]||null};
  }));
}

export async function checkGemini() {
  const {GEMINI_API_KEY:key,GEMINI_MODEL:model}=credentials();
  if(!key)return 'Save a Gemini API key first.';
  if(model!==models.Gemini)return 'Save the Gemini connection again to update the model.';
  try{
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model),{
      headers:{'x-goog-api-key':key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)
    });
    if(response.status===429)return 'Google rate limit reached. Please retry later.';
    if(response.status===404)return 'Google could not find the configured model.';
    if([400,401,403].includes(response.status))return 'Google rejected access. Check your Gemini key and its API restrictions.';
    if(response.ok && (await response.json()).name==='models/'+model)return null;
  }catch{}
  return 'Could not verify Gemini with Google. Retry later.';
}

export async function checkGrok(){
  const key=credentials().XAI_API_KEY;
  if(!key)return 'Save a Grok API key first.';
  if(key.startsWith('gsk_'))return 'The saved key looks like a Groq key. Grok needs an xAI API key from console.x.ai.';
  try{
    const response=await fetch('https://api.x.ai/v1/models',{
      headers:{Authorization:'Bearer '+key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)
    });
    if(response.status===429)return 'xAI rate limit reached. Retry later.';
    if(response.status===402)return 'Check your xAI billing balance.';
    if([400,401,403].includes(response.status)){
      const body=await response.json().catch(()=>null);
      // Inspect known error categories only. Raw provider messages may echo credentials.
      const reason=String(body?.error?.message||body?.message||'');
      if(/no credits|doesn.t have any credits|insufficient (credits|balance|funds)|exhausted.*credit|spending limit/i.test(reason))
        return 'xAI reports a credit or spending restriction. Check billing in the xAI console.';
      if(response.status===401)return 'xAI did not authenticate the key (401). Verify that it is an active xAI API key.';
      if(response.status===403)return 'xAI denied model listing (403). Check key permissions, team access and credits in the xAI console.';
      if(/invalid api key|incorrect api key|malformed api key/i.test(reason))return 'xAI reports an invalid API key. Replace it using the xAI console.';
      return 'xAI declined the model request (400). Verify the saved key in the xAI console.';
    }
    if(response.ok){
      const {data}=await response.json();
      if(Array.isArray(data))return data.some(m=>m.id===models.Grok)?null:'xAI accepted the key but did not list '+models.Grok+'.';
    }
  }catch{}
  return 'Could not verify Grok with xAI. Retry later.';
}

export async function checkGroq(){
  const key=credentials().GROQ_API_KEY;
  if(!key?.startsWith('gsk_'))return 'Save a GroqCloud API key first.';
  try{
    const response=await fetch('https://api.groq.com/openai/v1/models',{
      headers:{Authorization:'Bearer '+key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)
    });
    if(response.status===429)return 'Groq rate limit reached. Retry later.';
    if([400,401,403].includes(response.status))return 'Groq rejected access. Check the key and model permissions.';
    if(response.ok){
      const {data}=await response.json();
      if(Array.isArray(data))return data.some(m=>m.id===models.Groq)?null:'Groq accepted the key but did not list '+models.Groq+'.';
    }
  }catch{}
  return 'Could not verify Groq. Retry later.';
}
