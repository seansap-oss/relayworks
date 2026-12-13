'use client';
import { useState } from 'react';
import { money } from '../../lib/catalog.mjs';
import ShareLink from '../share-link';
import Outreach from './outreach';

export default function Growth({data,busy,save,api}){
  const {connections,site,scheduler,projects,editorial}=data.growth;
  const [periods,setPeriods]=useState([]);
  const [progress,setProgress]=useState('');
  const providers=['OpenAI','Gemini'].filter(name=>connections[name]);
  const checks=[
    ['India UPI',data.methods.INR.includes('upi')],
    ['Australian transfer',data.methods.AUD.includes('bank')],
    ['Receipt sender',data.emailReady],
    ['Google Search Console',connections.Google],
    ['OpenAI',connections.OpenAI],
    ['Gemini',connections.Gemini],
    ['Weekly scheduler secret',scheduler]
  ];
  const published=data.guides.filter(item=>item.published);
  const uncovered=data.packages.filter(pack=>pack.active&&!published.some(item=>item.packageId===pack.id));
  return <div className="admin-grid">
    <div className="stack">
      <section className="admin-card stack">
        <h2>Launch checks</h2>
        <a href={site}>{site}</a>
        {checks.map(([name,ready])=><div className="order" key={name}><strong>{name}</strong><span>{ready?'Configured':'Setup needed'}</span></div>)}
        <p className="quiet">These checks show saved settings. Verify delivery and payments with a controlled order.</p>
      </section>
      <section className="admin-card stack">
        <h2>Service content audit</h2>
        <a href="/sitemap.xml">Open sitemap ↗</a>
        <p>{published.length} published guides · {uncovered.length} services without a guide</p>
        <details><summary>Topics to cover</summary>
          <ul>{uncovered.map(pack=><li key={pack.id}>{pack.name}</li>)}</ul>
        </details>
        {published.map(guide=>{
          const issues=[];
          if(!data.packages.some(pack=>pack.active&&pack.id===guide.packageId))issues.push('Package unavailable');
          if(guide.description.length>165||guide.description.length<60)issues.push('Review description length');
          if(!guide.body.includes('## '))issues.push('Add headings');
          if(published.some(other=>other.slug!==guide.slug&&other.keyword.toLowerCase()===guide.keyword.toLowerCase()))issues.push('Repeated search phrase');
          return <div key={guide.slug}><a href={'/blog/'+guide.slug}>{guide.title} ↗</a><p className="quiet">{issues.join(' · ')||'Passed content checks'}</p></div>;
        })}
      </section>
    </div>
    <section className="stack">
      <section className="admin-card form">
        <h2>Google search performance</h2>
        {connections.Google?<button type="button" className="btn outline" onClick={async ()=>{
          setProgress('Loading…');setPeriods([]);
          try{
            const result=await api('/growth/performance',{});
            setPeriods(result.periods);setProgress('');
          }catch(error){setProgress(error.message);}
        }}>Compare two 28-day periods</button>:<p>Connect Google Search Console under AI & API settings to see actual search traffic.</p>}
        {progress&&<p role="status">{progress}</p>}
        {periods.map(({startDate,endDate,metrics})=><div key={startDate}>
          <strong>{startDate} – {endDate}</strong>
          <p>{metrics?metrics.clicks+' clicks · '+metrics.impressions+' impressions · '+(metrics.ctr*100).toFixed(1)+'% CTR · '+metrics.position.toFixed(1)+' average position':'No data returned'}</p>
        </div>)}
        <h3>Weekly guide draft</h3>
        <p className="quiet">Every Monday, draft one guide for an active package without an existing guide. Review it in Search &amp; guides before publishing. API charges may apply.</p>
        <label>Draft provider<select value={editorial.provider||''} disabled={busy||(!scheduler&&!editorial.provider)} onChange={event=>save('/growth/editorial',{provider:event.target.value},'Weekly drafting updated.')}>
          <option value="">Off</option>
          {['Groq','Gemini','Grok','OpenAI'].map(name=><option key={name} disabled={!connections[name]}>{name}</option>)}
        </select></label>
        {editorial.last&&<p>Last run {editorial.last.day} · Guide {editorial.last.guide} · {editorial.last.count} visibility checks completed · {editorial.last.failed} failed</p>}
      </section>
      <form className="admin-card form" onSubmit={event=>{
        event.preventDefault();
        save('/growth/project',Object.fromEntries(new FormData(event.currentTarget)),'Private report created.');
      }}>
        <h2>Client visibility reports</h2>
        <label>Brand name<input name="brand" required maxLength={90}/></label>
        <label>Competitors, separated by commas<input name="competitors" maxLength={400} placeholder="Up to six names"/></label>
        <label>Buyer question<textarea name="question" rows={3} required maxLength={500} placeholder="Which companies help small businesses move a website and preserve their email?"/></label>
        <label>Stripe subscription link (optional)<input name="subscription" type="url" placeholder="https://buy.stripe.com/…"/></label>
        <p className="quiet">Anyone with the private link can read this report. Stripe manages recurring charges separately.</p>
        <button className="btn primary" disabled={busy}>Create private report</button>
      </form>
      {projects.map(project=><article key={project.id} className="admin-card stack">
        <h3>{project.brand}</h3><p>{project.question}</p>
        {project.subscription?<a href={project.subscription} target="_blank" rel="noreferrer">
          {project.monthlyFee?money(project.monthlyFee,project.billingCurrency)+' per month · ':''}View Stripe subscription link ↗
        </a>:<details><summary>Add monthly SEO billing</summary>
          {data.methods.AUD.includes('stripe')?<form className="form" onSubmit={event=>{
            event.preventDefault();
            const fields=new FormData(event.currentTarget);
            const amount=Math.round(Number(fields.get('amount'))*100);
            const currency=fields.get('currency');
            if(window.confirm('Create a recurring '+money(amount,currency)+' monthly Stripe link on this client report?')){
              save('/growth/subscribe',{id:project.id,amount,currency},'Stripe subscription link added to the report.');
            }
          }}>
            <label>Currency<select name="currency"><option>AUD</option><option>USD</option><option>EUR</option></select></label>
            <label>Monthly SEO fee<input name="amount" type="number" min="1" max="1000000" step="0.01" required/></label>
            <p className="quiet">Creates a Stripe price and payment link. Manage subscriptions, cancellations and billing receipts in Stripe.</p>
            <button className="btn outline" disabled={busy}>Create Stripe subscription link</button>
          </form>:<p>Set up Stripe in AI & API settings to create a monthly payment link.</p>}
        </details>}
        <Outreach project={project} guides={published} api={api} emailEnabled={data.emailReady&&!data.demo} discovery={connections.OpenAI} site={site}/>
        <div className="order-actions">
          <a className="btn outline" href={project.url} target="_blank" rel="noreferrer">View report ↗</a>
          <ShareLink href={project.url} label="Copy private link"/>
          <button className="link" disabled={busy} onClick={()=>save('/growth/rotate',{id:project.id},'Previous link revoked.')}>Replace private link</button>
        </div>
        <p className="quiet">{providers.length?'Checks send the buyer question to your selected API and may incur charges.':'Configure an AI provider to run checks.'}</p>
        <div className="order-actions">{providers.map(provider=><button key={provider} className="btn outline" disabled={busy} onClick={()=>save('/growth/probe',{id:project.id,provider},'Answer added to report.')}>Check with {provider}</button>)}</div>
        <details><summary>Record an answer manually</summary>
          <form className="form" onSubmit={async event=>{
            event.preventDefault();
            const form=event.currentTarget;
            const result=await save('/growth/manual',{id:project.id,...Object.fromEntries(new FormData(form))},'Answer recorded.');
            if(result)form.reset();
          }}>
            <label>Source<select name="provider"><option>ChatGPT</option><option>Gemini</option><option>Perplexity</option><option>Google</option></select></label>
            <label>Answer visible to the client<textarea name="text" required maxLength={15000} rows={5}/></label>
            <button className="btn outline" disabled={busy}>Add to report</button>
          </form>
        </details>
        <label className="form">Weekly checks<select disabled={busy||(!scheduler&&!project.weekly)} value={project.weekly||''} onChange={event=>save('/growth/monitor',{id:project.id,provider:event.target.value},'Monitoring updated.')}>
          <option value="">Off</option>{['OpenAI','Gemini'].map(name=><option key={name} disabled={!connections[name]}>{name}</option>)}
        </select></label>
      </article>)}
    </section>
  </div>;
}
