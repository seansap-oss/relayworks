'use client';
import { useState } from 'react';

const setup={
  Stripe:['https://dashboard.stripe.com/apikeys','Activate your account. Create a webhook for checkout.session.completed and checkout.session.async_payment_succeeded. Use the same mode for the key and signing secret.'],
  Resend:['https://resend.com/domains','Verify your sending domain, add its DNS records, then create an API key with sending access. Use an address on that domain.'],
  OpenAI:['https://platform.openai.com/api-keys','Enable API billing and enter a Responses API model available to your account. Publisher research also requires web search support.'],
  Gemini:['https://aistudio.google.com/apikey','Create a Gemini API key and choose a model that supports generateContent.'],
  Google:['https://console.cloud.google.com/apis/library/searchconsole.googleapis.com','Enable Search Console API. Create a service account JSON key, then grant its email read access to your verified property in Search Console.'],
  Razorpay:['https://dashboard.razorpay.com/','Use the merchant account ID and API keys. Create a webhook for payment_link.paid and enter the same webhook secret here.'],
  PolarRank:['https://polarrank.ai/integrations/nextjs','Optional external blog feed. Connect the Next.js reader to /blog. The revalidation secret is optional.']
};
const paths={Stripe:'/api/webhook/stripe',Razorpay:'/api/webhook/razorpay',PolarRank:'/api/revalidate'};
const names={
  OPENAI_MODEL:'OpenAI model ID',GEMINI_MODEL:'Gemini model ID',GSC_SITE_URL:'Search Console property',GSC_SERVICE_ACCOUNT:'Service account JSON',
  RECEIPT_FROM:'Sender email',STRIPE_SECRET_KEY:'Stripe secret key',STRIPE_WEBHOOK_SECRET:'Stripe webhook signing secret',
  OPENAI_API_KEY:'OpenAI API key',GEMINI_API_KEY:'Gemini API key',RESEND_API_KEY:'Resend API key',
  RAZORPAY_KEY_ID:'Razorpay key ID',RAZORPAY_KEY_SECRET:'Key secret',RAZORPAY_ACCOUNT_ID:'Merchant account ID',RAZORPAY_WEBHOOK_SECRET:'Webhook secret',
  POLARRANK_READ_TOKEN:'Reader token',POLARRANK_REVALIDATE_SECRET:'Revalidation secret (optional)'
};

export default function Connections({data,save,busy}){
  const [group,select]=useState('Stripe');
  const {groups,enabled}=data.integrations;
  const {fields,revision,locked}=groups[group];
  const [url,help]=setup[group];
  return <div className="admin-grid">
    <section className="admin-card stack">
      <h2>Connections</h2>
      {Object.keys(setup).map(name=><button key={name} className={'package-row '+(name===group?'selected':'')} onClick={()=>select(name)}>
        <strong>{name}</strong>
        <span>{groups[name].locked?'Key unavailable':groups[name].fields.every(field=>field.set||field.name==='POLARRANK_REVALIDATE_SECRET')?'Settings saved':'Setup needed'}</span>
      </button>)}
      <p className="quiet">Saved indicates that fields are filled. Each provider verifies credentials when used.</p>
    </section>
    <form key={group+revision} className="form admin-card" autoComplete="off" onSubmit={async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const disable=event.nativeEvent.submitter?.value==='disable';
      if(disable&&!window.confirm('Disable '+group+' and remove the saved credentials?'))return;
      const {password,...values}=Object.fromEntries(new FormData(form));
      const result=await save('/integration',{password,fields:values,group,revision,disable},group+(disable?' disabled.':' settings saved.'));
      if(result)form.reset();
    }}>
      <h2>{group}</h2>
      <p>{help}</p>
      <a className="link" target="_blank" rel="noreferrer" href={url}>Open {group} ↗</a>
      {paths[group]&&<label>Webhook URL<input readOnly value={data.growth.site+paths[group]} onFocus={event=>event.target.select()}/></label>}
      {group==='Google'&&<a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Open Search Console ↗</a>}
      {(!enabled||locked)&&<p className="error">Set or restore INTEGRATION_ENCRYPTION_KEY on your host to manage connections.</p>}
      <p className="quiet">Leave saved fields blank to keep them. Credentials are encrypted on the server.</p>
      {fields.map(({name,set})=><label key={name}>{names[name]}
        {name==='GSC_SERVICE_ACCOUNT'?<textarea rows={5} name={name} spellCheck={false} placeholder={set?'Saved':'Paste the JSON key here'}/>:
          <input name={name} type={name==='RECEIPT_FROM'?'email':name.endsWith('_MODEL')||name==='GSC_SITE_URL'?'text':'password'}
            autoComplete="off" placeholder={set?'Saved':name==='GSC_SITE_URL'?'sc-domain:example.com':name}/>}
      </label>)}
      <label>Confirm admin password<input type="password" name="password" autoComplete="current-password" required/></label>
      <div className="order-actions">
        <button className="btn primary" disabled={busy||!enabled||locked}>Save connection</button>
        {fields.some(field=>field.set)&&<button className="btn outline" value="disable" disabled={busy||!enabled||locked}>Disable connection</button>}
      </div>
    </form>
  </div>;
}
