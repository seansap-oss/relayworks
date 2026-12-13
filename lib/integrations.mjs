import { AsyncLocalStorage } from 'node:async_hooks';
import { createCipheriv, createDecipheriv, createPrivateKey, randomBytes } from 'node:crypto';
import { all, audit, run, storageAvailable } from './db.mjs';

const groups={
  Groq:['GROQ_API_KEY'],
  Grok:['XAI_API_KEY'],
  OpenAI:['OPENAI_API_KEY','OPENAI_MODEL'],
  Gemini:['GEMINI_API_KEY','GEMINI_MODEL'],
  Google:['GSC_SERVICE_ACCOUNT','GSC_SITE_URL'],
  Resend:['RESEND_API_KEY','RECEIPT_FROM'],
  Stripe:['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET'],
  Razorpay:['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_ACCOUNT_ID','RAZORPAY_WEBHOOK_SECRET'],
  PolarRank:['POLARRANK_READ_TOKEN','POLARRANK_REVALIDATE_SECRET']
};
const context=new AsyncLocalStorage();
const key=()=>process.env.INTEGRATION_ENCRYPTION_KEY?.trim();
const ready=()=>/^[a-f0-9]{64}$/i.test(key()||'');
export const credentials=()=>context.getStore()?.values??process.env;

function encrypt(group,values){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',Buffer.from(key(),'hex'),iv);
  cipher.setAAD(Buffer.from(group));
  const body=Buffer.concat([cipher.update(JSON.stringify(values)),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64');
}

function decrypt(group,encoded){
  const data=Buffer.from(encoded,'base64');
  const cipher=createDecipheriv('aes-256-gcm',Buffer.from(key(),'hex'),data.subarray(0,12));
  cipher.setAAD(Buffer.from(group));
  cipher.setAuthTag(data.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString());
}

async function readSettings(){
  const values={},status={};
  const rows=storageAvailable()?await all('SELECT * FROM integrations'):[];
  for(const [group,fields] of Object.entries(groups)){
    const row=rows.find(item=>item.name===group);
    let saved={},locked=false;
    if(row){
      try{saved=decrypt(group,row.data);}
      catch{locked=true;}
    }
    for(const field of fields)values[field]=row?saved[field]:process.env[field];
    status[group]={revision:row?.revision||0,locked,fields:fields.map(name=>({name,set:Boolean(values[name])}))};
  }
  // Read a misplaced Groq key only when no explicit Groq configuration exists.
  // A dedicated row (even disabled) always wins. Never forward it to xAI.
  if(values.XAI_API_KEY?.startsWith('gsk_')){
    if(!status.Groq.revision&&!values.GROQ_API_KEY){
      values.GROQ_API_KEY=values.XAI_API_KEY;
      status.Groq.fields[0].set=true;
      status.Groq.legacy=true;
    }
    delete values.XAI_API_KEY;
    status.Grok.fields[0].set=false;
    status.Grok.misplaced=true;
  }
  return {values,status};
}

export async function withCredentials(callback){
  return context.run(await readSettings(),callback);
}
export async function integrationValue(name){
  return (context.getStore()||await readSettings()).values[name];
}
export function integrationStatus(){
  return {enabled:ready(),groups:context.getStore().status};
}

export async function updateIntegration(body){
  const {group,revision}=body;
  const fail=error=>Response.json({error},{status:400});
  if(!ready()||typeof group!=='string'||!Object.hasOwn(groups,group))return fail('Connection storage is unavailable.');
  const current=context.getStore();
  const status=current.status[group];
  if(status.locked)return fail('Restore the original encryption key before editing this connection.');
  const conflict=()=>Response.json({error:'Settings changed. Reload the page before saving.'},{status:409});
  if(status.revision!==revision)return conflict();
  const values={};
  if(!body.disable){
    for(const field of groups[group]){
      const input=body.fields?.[field];
      if(input!==undefined&&typeof input!=='string')return fail('Invalid field value.');
      const value=input?.trim()||current.values[field]||'';
      if(!value&&field!=='POLARRANK_REVALIDATE_SECRET')return fail('Complete the missing fields for this provider.');
      if(field!=='GSC_SERVICE_ACCOUNT'&&/[\r\n]/.test(value))return fail('Use one line per setting.');
      values[field]=value;
    }
    if(group==='Groq'&&!values.GROQ_API_KEY.startsWith('gsk_'))return fail('Use a GroqCloud API key from console.groq.com.');
    if(group==='Grok'&&values.XAI_API_KEY.startsWith('gsk_'))return fail('That looks like a Groq key. Grok requires a separate xAI key.');
    if(group==='Google'){
      try{
        const account=JSON.parse(values.GSC_SERVICE_ACCOUNT);
        if(!account.client_email||account.type!=='service_account')throw new Error();
        createPrivateKey(account.private_key);
      }catch{return fail('Paste the full Google service account JSON key.');}
      if(!/^(sc-domain:|https?:\/\/)\S+$/.test(values.GSC_SITE_URL))return fail('Use the exact domain or URL-prefix property from Search Console.');
    }
    if(group==='Resend'&&!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(values.RECEIPT_FROM))return fail('Enter a verified sender email address.');
    if(group==='Stripe'&&(!/^[sr]k_(test|live)_/.test(values.STRIPE_SECRET_KEY)||!values.STRIPE_WEBHOOK_SECRET.startsWith('whsec_')))return fail('Use a Stripe server key and webhook signing secret.');
    if(process.env.VERCEL_ENV==='production'&&
       (values.STRIPE_SECRET_KEY?.includes('_test_')||values.RAZORPAY_KEY_ID?.startsWith('rzp_test_'))){
      return fail('Use live payment keys here. Use a separate test deployment and database for provider test keys.');
    }
  }
  const encoded=encrypt(group,values);
  const changed=revision===0
    ?await run('INSERT OR IGNORE INTO integrations VALUES (?,1,?)',group,encoded)
    :await run('UPDATE integrations SET data=?,revision=revision+1 WHERE name=? AND revision=?',encoded,group,revision);
  if(!changed)return conflict();
  await audit(body.disable?'integration disabled':'integration saved',group);
  return Response.json({ok:true});
}
