'use client';
import SecretField from './secret-field.js';
import { useState } from 'react';

const setup={
  Groq:['https://console.groq.com/keys','GroqCloud runs GPT-OSS 20B for routine drafts. Free plan limits apply. Check your GroqCloud billing settings.'],
  Gemini:['https://aistudio.google.com/apikey','Create a dedicated Google AI Studio key. Leave billing off for free-tier use where available. Uses gemini-3.1-flash-lite.'],
  Grok:['https://console.x.ai/','Create an xAI API key for grok-4.7. Use prepaid credits, turn off auto-recharge and set invoiced spending to zero.'],
  OpenAI:['https://platform.openai.com/api-keys','Use a dedicated project key with access to gpt-5-mini. Publisher research also uses web search.'],
  Stripe:['https://dashboard.stripe.com/apikeys','Activate your account. Create a webhook for checkout.session.completed and checkout.session.async_payment_succeeded. Use the same mode for the key and signing secret.'],
  Resend:['https://resend.com/domains','Verify your sending domain, add its DNS records, then create an API key with sending access. Use an address on that domain.'],

  Google:['https://console.cloud.google.com/apis/library/searchconsole.googleapis.com','Enable Search Console API. Create a service account JSON key, then grant its email read access to your verified property in Search Console.'],
  Razorpay:['https://dashboard.razorpay.com/','Use the merchant account ID and API keys. Create a webhook for payment_link.paid and enter the same webhook secret here.'],
  PolarRank:['https://polarrank.ai/integrations/nextjs','Optional external blog feed. Connect the Next.js reader to /blog. The revalidation secret is optional.']
};
const paths={Stripe:'/api/webhook/stripe',Razorpay:'/api/webhook/razorpay',PolarRank:'/api/revalidate'};
const names={
  GROQ_API_KEY:'Groq API key', XAI_API_KEY:'Grok API key (xAI)',
  OPENAI_MODEL:'OpenAI model ID',GEMINI_MODEL:'Gemini model ID',GSC_SITE_URL:'Search Console property',GSC_SERVICE_ACCOUNT:'Service account JSON',
  RECEIPT_FROM:'Sender email',STRIPE_SECRET_KEY:'Stripe secret key',STRIPE_WEBHOOK_SECRET:'Stripe webhook signing secret',
  OPENAI_API_KEY:'OpenAI API key',GEMINI_API_KEY:'Gemini API key',RESEND_API_KEY:'Resend API key',
  RAZORPAY_KEY_ID:'Razorpay key ID',RAZORPAY_KEY_SECRET:'Key secret',RAZORPAY_ACCOUNT_ID:'Merchant account ID',RAZORPAY_WEBHOOK_SECRET:'Webhook secret',
  POLARRANK_READ_TOKEN:'Reader token',POLARRANK_REVALIDATE_SECRET:'Revalidation secret (optional)'
};

export default function Connections({data,save,busy,feedback}){
  const [lastAction,setLastAction]=useState('');
  const resultFor=action=>lastAction===action&&feedback&&
    <p role="status" className={feedback.error?'error':'notice'}>{feedback.text}</p>;
  const {groups,enabled}=data.integrations;
  const proposed=groups.Groq.legacy||!data.ai.monthly?'Groq':data.ai.provider;
  const [group,select]=useState(proposed);
  const [mode,setMode]=useState(data.ai.caps?data.ai.provider:groups.Groq.legacy||!data.ai.monthly?'Groq':'shared');
  const split=mode!=='shared';
  const {fields,revision,locked}=groups[group];
  const [url,help]=setup[group];
  const ai=data.ai;
  return <div className="stack">
    <form className="form admin-card" key={JSON.stringify([ai.provider,ai.monthly,ai.caps])} onSubmit={async e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const {password,provider,monthly,Grok,Groq,Gemini}=Object.fromEntries(new FormData(form));
      setLastAction('limits');
      const cents=value=>Math.round(Number(value)*100);
      const options=split?{caps:{[mode]:cents(mode==='Groq'?Groq:Grok),Gemini:cents(Gemini)}}:{provider,monthly:cents(monthly)};
      if(await save('/ai',{password,...options},'AI limits updated.'))form.reset();
    }}>
      <h2>AI spending · {ai.period} UTC</h2>
      <strong>US${(ai.used/100).toFixed(2)} reserved of US${(ai.monthly/100).toFixed(2)} · {ai.attempts} attempts</strong>
      <progress style={{width:'100%'}} value={ai.used} max={ai.monthly||1}/>
      <p className="notice">{ai.provider==='Grok'&&groups.Grok.misplaced?'Grok is unavailable. Confirm the Groq routing below to switch providers.':!ai.monthly?'AI generation is paused. Save limits to enable it.':ai.caps?'Active · '+ai.provider+' first, Gemini backup':'Active · '+ai.provider+' for customer ads, shared budget'}</p>
      {groups.Groq.legacy&&<p className="notice">A Groq key was entered under Grok (xAI). RelayWorks uses it only with Groq. Rotate it under Groq, then remove the old entry under Grok.</p>}
      <label>Routing<select value={mode} onChange={e=>setMode(e.target.value)}>
        <option value="Groq">Groq first → Gemini backup</option>
        <option value="Grok">Grok (xAI) first → Gemini backup</option>
        <option value="shared">Single customer provider · shared allowance</option>
      </select></label>
      {split?<div className="stack">
        <div className="two">{[mode,'Gemini'].map(provider=><label key={provider}>{provider} per month (USD)
          <input type="number" name={provider} min="0" max="1000" step="0.01" required
            defaultValue={(ai.caps?.[provider]??(provider===mode?1000:500))/100}/>
          <span className="quiet">USD {((ai.byProvider[provider]||0)/100).toFixed(2)} reserved · {data.growth.connections[provider]?'Configured':'Unavailable'}</span>
        </label>)}</div>
        <p className="quiet">Customer ads and {mode} drafts can use Gemini when {mode} denies access, is unavailable or runs out of allowance. Each attempt must fit both site and order limits. Choose Gemini directly for individual drafts. Other providers are paused in this mode.</p>
      </div>:
      <div className="two"><label>Customer ad provider<select name="provider" defaultValue={ai.provider}>{['Groq','Gemini','Grok','OpenAI'].map(p=><option key={p}>{p}</option>)}</select></label>
        <label>Site limit per month (USD)<input type="number" min="0" max="1000" step="0.01" name="monthly" defaultValue={ai.monthly/100} required/></label></div>}
      <p className="quiet">Zero pauses the corresponding allowance. Each customer ad attempt reserves US$0.10, staff and scheduled requests US$0.20, and web research US$0.50. Failed calls keep their reserve. These are conservative allowances, not billed costs. Set provider limits too. Edit each package to include ads.</p>
      <SecretField/>
      <p className="quiet">Use the password you use to sign in to RelayWorks admin.</p>
      {resultFor('limits')}
      <button className="btn primary" disabled={busy}>Save AI limits</button>
    </form>
    <div className="admin-grid">
    <section className="admin-card stack">
      <h2>API keys &amp; integrations</h2>
      {Object.keys(setup).map(name=><button key={name} className={'package-row '+(name===group?'selected':'')} onClick={()=>{select(name);setLastAction('');}}>
        <strong>{name==='Google'?'Google Search Console':name}</strong>
        <span>{groups[name].misplaced?'Groq key · ignored by xAI':groups[name].locked?'Key unavailable':groups[name].fields.every(field=>field.set||field.name==='POLARRANK_REVALIDATE_SECRET')?'Settings saved':'Setup needed'}</span>
      </button>)}
      <p className="quiet">Saved indicates that fields are filled. Each provider verifies credentials when used.</p>
    </section>
    <form key={group+revision} className="form admin-card" autoComplete="off" onSubmit={async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const disable=event.nativeEvent.submitter?.value==='disable';
      if(disable&&!window.confirm('Disable '+group+' and remove the saved credentials?'))return;
      const {password,...values}=Object.fromEntries(new FormData(form));
      setLastAction(group);
      const result=await save('/integration',{password,fields:values,group,revision,disable},group+(disable?' disabled.':' settings saved.'));
      if(result)form.reset();
    }}>
      <h2>{group}</h2>
      <p>{help}</p>
      {groups[group].misplaced&&<p className="notice">This entry contains a Groq key. Save a replacement in Groq before disabling this entry.</p>}
      <a className="link" target="_blank" rel="noreferrer" href={url}>Open {group} ↗</a>
      {paths[group]&&<label>Webhook URL<input readOnly value={data.growth.site+paths[group]} onFocus={event=>event.target.select()}/></label>}
      {group==='Google'&&<a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Open Search Console ↗</a>}
      {(!enabled||locked)&&<p className="error">Set or restore INTEGRATION_ENCRYPTION_KEY on your host to manage connections.</p>}
      <p className="quiet">Leave saved fields blank to keep them. Credentials are encrypted on the server.</p>
      {fields.filter(field=>!field.name.endsWith('_MODEL')).map(({name,set})=>{
        const placeholder=set?'Saved':name==='GSC_SITE_URL'?'sc-domain:example.com':name;
        if(name==='GSC_SERVICE_ACCOUNT')return <label key={name}>{names[name]}
          <textarea rows={5} name={name} spellCheck={false} placeholder={set?'Saved':'Paste the JSON key here'}/></label>;
        if(name==='RECEIPT_FROM'||name==='GSC_SITE_URL')return <label key={name}>{names[name]}
          <input name={name} type={name==='RECEIPT_FROM'?'email':'text'} autoComplete="off" placeholder={placeholder}/></label>;
        return <SecretField key={name} name={name} label={names[name]} placeholder={placeholder}/>;
      })}
      <SecretField/>
      <p className="quiet">Enter your RelayWorks admin sign-in password to save changes. Show only reveals what you type here. Saved keys stay private.</p>
      {resultFor(group)}
      <div className="order-actions">
        <button className="btn primary" disabled={busy||!enabled||locked}>Save connection</button>
        {(fields.some(field=>field.set)||group==='Grok'&&revision>0)&&<button className="btn outline" value="disable" disabled={busy||!enabled||locked}>Disable connection</button>}
      </div>
      {['Groq','Grok','Gemini'].includes(group)&&<>
        <p className="quiet">Check the saved key and model with {group==='Groq'?'GroqCloud':group==='Grok'?'xAI':'Google'} without generating content. Unsaved changes are ignored.</p>
        <button type="button" className="btn outline" disabled={busy||locked||!fields.every(f=>f.set)}
          onClick={()=>{
            setLastAction(group);
            if(group==='Groq')save('/groq-check',{},'Groq accepted the saved key and listed GPT-OSS 20B. No content generated.');
            else if(group==='Grok')save('/grok-check',{},'xAI accepted the saved Grok key and listed grok-4.7. No content generated.');
            else save('/gemini-check',{},'Google accepted the saved Gemini key and returned the configured model. No content generated.');
          }}>Check saved {group} key</button>
      </>}
    </form>
  </div></div>;
}
