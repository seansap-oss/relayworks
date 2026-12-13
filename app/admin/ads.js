'use client';
import { useEffect, useState } from 'react';
import { currencies, money, packageLink } from '../../lib/catalog.mjs';

const fields=[
  ['headline','Headline 1',30],['alternative','Headline 2',30],['third','Headline 3',30],
  ['description','Description 1',90],['second','Description 2',90],['social','Social post',1500]
];

function start(pack,preferred){
  if(!pack)return null;
  const currency=pack.prices[preferred]||pack.term==='quote'?preferred:currencies.find(code=>pack.prices[code]);
  return {packageId:pack.id,currency,audience:'Small business owners',headline:pack.name.length<=30?pack.name:'Business IT by RelayWorks',
    alternative:'Get Help From RelayWorks',third:pack.term==='quote'?'Request a Custom Quote':'Explore Service Packages',
    description:pack.description.length<=90?pack.description:'Choose an IT service that fits your business. Get help with setup and handover.',
    second:pack.term==='quote'?'Tell us about your project and request a tailored quote.':'Review the scope and service fee before you book.',
    social:pack.name+'\n\n'+pack.description};
}

export default function Ads({data,api}){
  const available=data.packages.filter(item=>item.active);
  const [list,setList]=useState([]);
  const [form,setForm]=useState(()=>start(available[0],data.storefront.currency||'INR'));
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [dirty,setDirty]=useState(false);
  const providers=['Groq','Gemini','Grok','OpenAI'].filter(name=>data.growth.connections[name]);
  const item=available.find(pack=>pack.id===form?.packageId);
  useEffect(()=>{
    api('/growth/campaigns',{}).then(result=>setList(result.items)).catch(error=>setMessage(error.message));
  },[api]);
  if(!form)return <p>Publish a service package to start a campaign.</p>;
  function select(value){
    setForm(value);setMessage('');setDirty(false);
  }
  function update(values){setForm({...form,...values});setDirty(true);setMessage('');}
  async function request(provider){
    setBusy(true);setMessage('');
    try{
      if(provider){
        const {copy,model}=await api('/growth/ad-draft',{...form,provider});
        update(copy);
        setMessage('Drafted with '+model+'.');
      }else{
        const {id}=await api('/growth/campaign',form);
        const result=await api('/growth/campaigns',{});
        setList(result.items);
        select(result.items.find(entry=>entry.id===id));
        setMessage('Campaign saved. Use the tracked link in your ad.');
      }
    }catch(error){setMessage(error.message);}
    finally{setBusy(false);}
  }
  const link=form.id&&data.growth.site+packageLink(form.packageId,form.currency)+'&campaign='+form.id;
  const text=[form.headline,form.alternative,form.third,form.description,form.second,link,'',form.social,link].join('\n');
  return <div className="admin-grid">
    <section className="admin-card stack">
      <h2>Ad studio</h2>
      <p className="quiet">Prepare search and social copy. Saving creates a tracked package link. Publish through your own ad account.</p>
      <button className="btn outline" disabled={busy} onClick={()=>select(start(available[0],data.storefront.currency||'INR'))}>New campaign</button>
      {list.map(entry=><button className={'package-row '+(entry.id===form.id?'selected':'')} key={entry.id} disabled={busy} onClick={()=>select(entry)}>
        <strong>{entry.headline}</strong><span>{entry.audience}</span>
        {entry.totals.map(row=><span key={row.currency}>{row.orders} {row.orders===1?'order':'orders'} · {money(row.revenue,row.currency)} paid</span>)}
        {!entry.totals.length&&<span>0 orders</span>}
      </button>)}
      <p className="quiet">Order totals reflect checkouts started through each campaign link. Revenue includes confirmed payments only.</p>
    </section>
    <form className="form admin-card" onSubmit={event=>{event.preventDefault();request();}}>
      <h2>{form.id?'Edit campaign':'Create a campaign'}</h2>
      <label>Service<select value={form.packageId} disabled={busy||!!form.id} onChange={event=>select(start(available.find(pack=>pack.id===event.target.value),form.currency))}>
        {!item&&<option value={form.packageId}>Package hidden</option>}
        {available.map(pack=><option key={pack.id} value={pack.id}>{pack.name}</option>)}
      </select></label>
      {item&&<label>Checkout currency<select value={form.currency} disabled={busy} onChange={event=>update({currency:event.target.value})}>
        {currencies.filter(code=>item.prices[code]||item.term==='quote').map(code=><option key={code} value={code}>{item.prices[code]?money(item.prices[code],code):code+' · Quote'}</option>)}
      </select></label>}
      <label>Audience<input required value={form.audience} maxLength={160} disabled={busy} onChange={event=>update({audience:event.target.value})}/></label>
      <p className="quiet">{providers.length?'AI replaces the copy below using your service and audience. API charges may apply.':'Starter copy is editable. Connect Groq, Gemini, Grok or OpenAI under AI & API settings to generate variations.'}</p>
      <div className="order-actions">{providers.map(provider=><button type="button" className="btn outline" disabled={busy||!item} key={provider} onClick={()=>request(provider)}>Draft with {provider}</button>)}</div>
      {fields.map(([key,label,max])=><label key={key}>{label} · {form[key].length}/{max}
        <textarea required disabled={busy} rows={key==='social'?5:2} value={form[key]} maxLength={max} onChange={event=>update({[key]:event.target.value})}/>
      </label>)}
      <button className="btn primary" disabled={busy||!item}>{busy?'Working…':'Save campaign'}</button>
      {message&&<p role="status" className="notice">{message}</p>}
      {link&&!dirty&&item&&<>
        <label>Tracked checkout URL<input readOnly value={link} onFocus={event=>event.target.select()}/></label>
        <div className="order-actions">
          <a href={link} className="btn outline" target="_blank" rel="noreferrer">Preview checkout</a>
          <a className="btn outline" download={'RelayWorks-'+item.id+'.txt'} href={'data:text/plain;charset=utf-8,'+encodeURIComponent(text)}>Download ad copy</a>
        </div>
      </>}
    </form>
  </div>;
}
