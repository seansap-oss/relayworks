import { credentials } from './integrations.mjs';
import { sign } from 'node:crypto';
import { demo } from './security.mjs';

export function connections(){
  const env=credentials();
  return {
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
  if(!response.ok)throw new Error('Provider returned HTTP '+response.status);
  return response.json();
}

export async function answer(provider,prompt,search=false){
  if(!['OpenAI','Gemini'].includes(provider)||!connections()[provider])throw new Error('Provider unavailable');
  let text,model;
  let citations=[];
  if(provider==='OpenAI'){
    model=credentials().OPENAI_MODEL;
    const result=await post('https://api.openai.com/v1/responses',{
      model,input:prompt,store:false,max_output_tokens:3000,
      ...(search?{tools:[{type:'web_search'}]}:{})
    },{Authorization:'Bearer '+credentials().OPENAI_API_KEY});
    text=result.output?.flatMap(item=>item.content||[]).filter(part=>part.type==='output_text').map(part=>part.text).join('\n');
    citations=result.output?.flatMap(item=>item.content||[]).flatMap(part=>part.annotations||[])
      .filter(note=>note.type==='url_citation').map(note=>note.url)||[];
  }else{
    model=credentials().GEMINI_MODEL;
    const result=await post('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
      contents:[{parts:[{text:prompt}]}],generationConfig:{maxOutputTokens:3000}
    },{'x-goog-api-key':credentials().GEMINI_API_KEY});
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
