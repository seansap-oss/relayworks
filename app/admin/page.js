'use client';
import { useEffect, useState } from 'react';
import { currencies, money } from '../../lib/catalog.mjs';
import { states } from '../../lib/tax.mjs';

const status={pending:'Awaiting payment',paid:'Payment received',quote:'Quote requested',offered:'Ready to share',withdrawn:'Withdrawn','checkout-error':'Checkout error'};
const methods={bank:'Bank transfer',upi:'UPI direct transfer',demo:'Demo payment',razorpay:'Razorpay',stripe:'Stripe',quote:'Quote'};
const empty={name:'',description:'',category:'',subcategory:'',term:'one-time',active:true,prices:{}};
function minorUnits(value) {
  if(!/^\d+(?:\.\d{1,2})?$/.test(value)) return NaN;
  const [whole,decimal='']=value.split('.');
  return Number(whole)*100+Number(decimal.padEnd(2,'0'));
}
async function api(path,body) {
  const response=await fetch('/api/admin'+path,body===undefined?{cache:'no-store'}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  const data=await response.json();
  if(!response.ok) throw Object.assign(new Error(data.error),{status:response.status});
  return data;
}
function PackageForm({item,categories,save,busy}) {
  const [term,setTerm]=useState(item.term);
  return <form className="form admin-card" onSubmit={event=>{
    event.preventDefault();
    const form=Object.fromEntries(new FormData(event.currentTarget));
    const prices=Object.fromEntries(currencies.map(currency=>[currency,term==='quote'||!form[currency]?null:minorUnits(form[currency])]));
    save('/package',{id:item.id,name:form.name,description:form.description,category:form.category,
      subcategory:form.subcategory,tier:form.tier,term,active:form.active==='on',prices,
      gstAU:form.gstAU==='on',gstIN:form.gstIN?minorUnits(form.gstIN):0,sac:form.sac,
      scope:form.scope,receiptLines:form.receiptLines,providerUrl:form.providerUrl,domainOptions:form.domainOptions==='on'},'Package saved.');
  }}>
    <h2>{item.id?'Edit package':'New package'}</h2>
    <label>Package name<input name="name" required maxLength={90} defaultValue={item.name}/></label>
    <div className="two">
      <label>Category<input name="category" list="category-options" required maxLength={60} defaultValue={item.category}/></label>
      <label>Subcategory<input name="subcategory" maxLength={60} defaultValue={item.subcategory}/></label>
    </div>
    <datalist id="category-options">{categories.map(category=><option value={category} key={category}/>)}</datalist>
    <label>Description<textarea name="description" maxLength={650} required rows={3} defaultValue={item.description}/></label>
    <label>Included scope, one item per line<textarea name="scope" maxLength={880} rows={4} defaultValue={(item.scope||[]).join('\n')} placeholder="DNS configuration&#10;Email routing&#10;Handover and documentation"/></label>
    <label>Recommended provider link (optional)<input name="providerUrl" type="url" maxLength={450} defaultValue={item.providerUrl} placeholder="https://…"/></label>
    <label className="checkbox"><input name="domainOptions" type="checkbox" defaultChecked={item.domainOptions??item.category==='Domains & DNS'}/> Ask for domain, years and DNS configuration at checkout</label>
    <label>Package receipt lines, one per line<textarea name="receiptLines" maxLength={500} rows={3} defaultValue={(item.receiptLines||[]).join('\n')} /></label>
    <div className="two"><label>Service tier<select name="tier" defaultValue={item.tier||''}><option value="">No tier</option><option>Basic</option><option>Medium</option><option>Custom</option></select></label>
    <label>Billing<select value={term} onChange={event=>setTerm(event.target.value)}><option value="one-time">One-time</option><option value="month">One month</option><option value="year">One year</option><option value="quote">Custom quote</option></select></label></div>
    {term!=='quote'&&<fieldset><legend>Prices</legend><div className="two">{currencies.map(code=><label key={code}>{code}<input name={code} inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" placeholder="Quote only" defaultValue={item.prices[code]?String(item.prices[code]/100):''}/></label>)}</div><p className="quiet">Leave a currency blank to offer a quote in that currency.</p></fieldset>}
    <fieldset><legend>GST for this service</legend>
      <label className="checkbox"><input type="checkbox" name="gstAU" defaultChecked={item.gstAU}/> Australian standard GST</label>
      <div className="two"><label>India GST rate (%)<input name="gstIN" type="number" min="0" max="40" step="0.01" defaultValue={item.gstIN?item.gstIN/100:0}/></label>
      <label>India service code (SAC)<input name="sac" inputMode="numeric" maxLength={8} defaultValue={item.sac}/></label></div>
      <p className="quiet">Enter GST-inclusive prices. GST appears when the relevant seller profile is enabled.</p>
    </fieldset>
    <label className="checkbox"><input name="active" type="checkbox" defaultChecked={item.active}/> Show in storefront</label>
    <button className="btn primary" disabled={busy}>Save package</button>
  </form>;
}
function BankForm({info,save,busy}){
  return <form className="form admin-card" onSubmit={event=>{
    event.preventDefault();save('/bank',Object.fromEntries(new FormData(event.currentTarget)),'Bank settings saved.');
  }}>
    <h2>Australian bank transfer</h2>
    <p className="quiet">Enter a PayID registered with your bank, a BSB and account number, or both. Orders created before a change retain their original transfer instructions.</p>
    <div className="two">
      <label>Registered payee name<input name="name" defaultValue={info.name} maxLength={120}/></label>
      <label>PayID<input name="payid" defaultValue={info.payid} maxLength={120}/></label>
      <label>BSB<input name="bsb" inputMode="numeric" defaultValue={info.bsb} placeholder="000-000" maxLength={7}/></label>
      <label>Account number<input name="number" inputMode="numeric" defaultValue={info.number} maxLength={10}/></label>
    </div>
    <label>Confirm admin password<input name="password" required type="password" autoComplete="current-password"/></label>
    <button className="btn primary" disabled={busy}>Save bank settings</button>
  </form>;
}
function UpiForm({info,save,busy}){
  const [qr,setQr]=useState('');
  const [loading,setLoading]=useState(false);
  const [problem,setProblem]=useState('');
  return <form className="form admin-card" onSubmit={event=>{
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    delete fields.upload;
    save('/upi',{...fields,qr,clearQr:fields.clearQr==='on'},'UPI settings saved.');
  }}>
    <h2>India UPI transfer</h2>
    <p className="quiet">Use your registered merchant UPI ID. An optional bank QR can be checked against that ID. Each checkout gets its own amount and order reference.</p>
    <div className="two"><label>Registered payee name<input name="name" defaultValue={info.name} maxLength={82}/></label><label>Merchant UPI ID<input name="upiId" defaultValue={info.id} maxLength={158}/></label></div>
    <label>Merchant QR (PNG, ≤ 100 KB)<input name="upload" type="file" accept="image/png" onChange={event=>{
      const file=event.target.files[0];
      setQr('');setProblem('');
      if(!file)return;
      if(file.type!=='image/png'||file.size>100000){event.target.value='';setProblem('Choose a PNG under 100 KB.');return;}
      setLoading(true);
      const reader=new FileReader();
      reader.onload=()=>{setQr(String(reader.result));setLoading(false);};
      reader.onerror=()=>{setProblem('The QR image could not be read.');setLoading(false);};
      reader.readAsDataURL(file);
    }}/></label>
    {problem&&<p className="error" role="alert">{problem}</p>}
    {info.qr&&<div className="upi-preview"><img src={info.qr} width="84" height="84" alt="Verified merchant QR"/><label className="checkbox"><input type="checkbox" name="clearQr"/> Remove stored QR</label></div>}
    <label>Confirm admin password<input name="password" required type="password" autoComplete="current-password"/></label>
    <button className="btn primary" disabled={busy||loading}>Save UPI settings</button>
  </form>;
}
function TaxForm({info,save,busy}){
  return <form className="form admin-card" onSubmit={event=>{
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    save('/tax',{...fields,auEnabled:fields.auEnabled==='on',inEnabled:fields.inEnabled==='on'},'GST profiles saved.');
  }}>
    <h2>GST and receipt details</h2>
    <p className="quiet">Enable a profile for a GST-registered supplier, then set the tax treatment for each service in Packages.</p>
    <fieldset className="form"><legend>Australia</legend>
      <label className="checkbox"><input type="checkbox" name="auEnabled" defaultChecked={info.au?.enabled}/> Enable Australian GST profile</label>
      <div className="two"><label>Legal supplier name<input name="auName" defaultValue={info.au?.name} maxLength={120}/></label><label>Supplier ABN<input name="abn" defaultValue={info.au?.id} maxLength={20}/></label></div>
      <label>Supplier address<input name="auAddress" defaultValue={info.au?.address} maxLength={220}/></label>
    </fieldset>
    <fieldset className="form"><legend>India</legend>
      <label className="checkbox"><input type="checkbox" name="inEnabled" defaultChecked={info.india?.enabled}/> Enable India GST profile</label>
      <div className="two"><label>Legal supplier name<input name="inName" defaultValue={info.india?.name} maxLength={120}/></label><label>Supplier GSTIN<input name="gstin" defaultValue={info.india?.id} maxLength={15}/></label></div>
      <label>Supplier address<input name="inAddress" defaultValue={info.india?.address} maxLength={220}/></label>
    </fieldset>
    <label>Confirm admin password<input name="password" required type="password" autoComplete="current-password"/></label>
    <button className="btn primary" disabled={busy}>Save GST profiles</button>
  </form>;
}
function Fulfilment({orders,save,busy}) {
  return <section className="form" aria-label="Recent orders">
    {orders.length===0&&<p className="empty">New orders and quote requests will appear here.</p>}
    {orders.map(order=><article className="admin-card stack" key={order.id}>
      <div className="summary"><strong>{order.name}</strong><strong>{status[order.status]}</strong></div>
      <p>{order.customer} · {order.email}</p>
      <p className="quiet">{order.id} · {methods[order.method]}{order.amount&&' · '+money(order.amount,order.currency)}</p>
      {order.note&&<p className="order-note">{order.note}</p>}
      {order.domain&&<p className="quiet">Domain: {order.domain}{order.years?' · '+order.years+' year(s) requested':''}</p>}
      {order.configuration&&<p className="order-note">Configuration: {order.configuration}</p>}
      {!!order.scope?.length&&<ul className="package-scope">{order.scope.map((entry,index)=><li key={index}>{entry}</li>)}</ul>}
      {order.invoiceItems?<div className="stack">
        <ul className="package-scope">{order.invoiceItems.map((item,index)=><li key={index}>{item.name} · {money(item.amount,'INR')}</li>)}</ul>
        {order.quoteUrl&&<PaymentRequestLinks url={order.quoteUrl} paid={order.status==='paid'}/>}
        {order.status==='offered'&&<button type="button" className="btn outline" disabled={busy} onClick={()=>save('/quote-withdraw',{id:order.id},'Payment request withdrawn.')}>Withdraw payment request</button>}
      </div>:['quote','offered'].includes(order.status)&&<QuoteOffer key={order.quoteUrl||order.status} order={order} save={save} busy={busy}/>}
      {order.bank&&<p className="quiet">Transfer destination on this order: {order.bank.name}{order.bank.bsb?' · BSB '+order.bank.bsb+' · Account ending '+order.bank.number.slice(-4):''}{order.bank.payid?' · PayID '+order.bank.payid:''}</p>}
      {order.upi&&<p className="quiet">UPI destination on this order: {order.upi.name} · {order.upi.id}</p>}
      {!!order.tax?.lines.length&&<p className="quiet">{order.tax.lines.map(line=>line.label+' '+money(line.amount,order.currency)).join(' · ')}</p>}
      {order.status==='pending'&&['bank','upi','demo'].includes(order.method)&&<form className="form" onSubmit={event=>{
        event.preventDefault();const form=new FormData(event.currentTarget);
        save('/verify',{id:order.id,credit:form.get('credit'),amount:minorUnits(form.get('received')),currency:order.currency},'Payment verified.');
      }}>
        <p className="quiet">{order.method==='demo'?'Enter a fictional credit reference and the displayed total.':'Match the bank credit to the order ID, amount, and original payee before confirming.'}</p>
        <div className="two"><label>Bank credit reference<input name="credit" required minLength={4} maxLength={120}/></label><label>Amount received ({order.currency})<input name="received" required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?"/></label></div>
        <button className="btn primary" disabled={busy}>Confirm {order.method==='demo'?'demo payment':order.method==='upi'?'UPI credit':'bank credit'}</button>
      </form>}
      {order.status==='paid'&&<div><p className="quiet">Receipt email: {order.receipt}</p>{order.receipt==='pending'&&<button className="btn outline" disabled={busy} onClick={()=>save('/receipt',{id:order.id},'Receipt delivery checked.')}>Retry receipt</button>}</div>}
    </article>)}
  </section>;
}
function PaymentRequestLinks({url,paid=false}){
  const key=new URL(url).searchParams.get('order');
  return <div className="stack">
    <label>Private client link<input readOnly value={url} onFocus={event=>event.currentTarget.select()}/></label>
    <div className="order-actions"><a className="btn outline" href={'/api/'+(paid?'receipt':'payment-request')+'?token='+encodeURIComponent(key)} download>{paid?'Download paid receipt':'Download payment request'}</a></div>
  </div>;
}
function InvoiceForm({packages,save,busy,result,ready}){
  const [rows,setRows]=useState([{key:0,packageId:'',amount:''}]);
  const nextKey=Math.max(...rows.map(row=>row.key))+1;
  const total=rows.reduce((sum,row)=>sum+(minorUnits(row.amount)||0),0);
  function edit(key,fields){setRows(current=>current.map(row=>row.key===key?{...row,...fields}:row));}
  return <section className="stack">
    {result&&<div className="admin-card stack"><h2>Ready to share</h2><PaymentRequestLinks url={result.url}/></div>}
    <form className="form admin-card" onSubmit={event=>{
      event.preventDefault();
      const values=Object.fromEntries(new FormData(event.currentTarget));
      const {customer,email,address,state,taxId,title,domain,years,scope}=values;
      save('/payment-request',{customer,email,address,state,taxId,title,domain,years,scope,
        items:rows.map(row=>({packageId:row.packageId,amount:minorUnits(row.amount),description:values['description-'+row.key]}))},'Payment request created.');
    }}>
      <h2>Create an INR payment request</h2>
      {!ready&&<p className="notice">The link can be prepared now. Enable a UPI payment method in Payment settings before sending it.</p>}
      <div className="two"><label>Client name<input name="customer" maxLength={100} required/></label><label>Client email<input name="email" type="email" maxLength={254} required/></label></div>
      <label>Project title<input name="title" maxLength={90} placeholder="Domain, hosting and backend services"/></label>
      <label>Indian billing address<input name="address" maxLength={200} required/></label>
      <div className="two"><label>Billing state or union territory<select name="state" defaultValue="" required><option value="" disabled>Choose the state or territory</option>{states.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>
      <label>Client GSTIN (optional)<input name="taxId" maxLength={15}/></label></div>
      <div className="two"><label>Domain (optional)<input name="domain" maxLength={253} placeholder="example.com"/></label><label>Registration term in years<input name="years" type="number" min="1" max="10" step="1"/></label></div>
      {rows.map((row,index)=><fieldset className="form invoice-item" key={row.key}><legend>Service {index+1}</legend>
        <div className="two"><label>Package<select value={row.packageId} required onChange={event=>{
          const packageId=event.target.value;
          const price=packages.find(pack=>pack.id===packageId)?.prices?.INR;
          edit(row.key,{packageId,amount:price?String(price/100):''});
        }}><option value="" disabled>Choose a package</option>{packages.map(pack=><option key={pack.id} value={pack.id}>{pack.name}</option>)}</select></label>
        <label>Fee in INR, including applicable GST<input value={row.amount} onChange={event=>edit(row.key,{amount:event.target.value})} required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?"/></label></div>
        <label>Line description (optional)<input name={'description-'+row.key} maxLength={100}/></label>
        {rows.length>1&&<button type="button" className="link" onClick={()=>setRows(current=>current.filter(item=>item.key!==row.key))}>Remove service</button>}
      </fieldset>)}
      {rows.length<8&&<button type="button" className="btn outline" onClick={()=>setRows(current=>[...current,{key:nextKey,packageId:'',amount:''}])}>Add service</button>}
      <label>Scope or client notes<textarea name="scope" maxLength={880} rows={3}/></label>
      <div className="summary"><strong>Total due</strong><strong>{money(total,'INR')}</strong></div>
      <button className="btn primary" disabled={busy}>Create payment link and PDF</button>
    </form>
  </section>;
}
function QuoteOffer({order,save,busy}){
  return <form className="form" onSubmit={event=>{
    event.preventDefault();
    const data=Object.fromEntries(new FormData(event.currentTarget));
    save('/quote',{id:order.id,...data,amount:minorUnits(data.amount)},'Quote link is ready to share.');
  }}>
    {order.quoteUrl&&<label>Private quote link<input readOnly value={order.quoteUrl} onFocus={event=>event.currentTarget.select()}/></label>}
    <div className="two"><label>Final price including applicable GST<input name="amount" required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" defaultValue={order.amount?String(order.amount/100):''}/></label>
    <label>Quote currency<select name="currency" defaultValue={order.currency}>{currencies.map(currency=><option key={currency}>{currency}</option>)}</select></label></div>
    <label>Agreed scope, one item per line<textarea name="scope" rows={3} required maxLength={880} defaultValue={(order.scope||[]).join('\n')}/></label>
    <label>Additional receipt notes<textarea name="receiptLines" rows={2} maxLength={500} defaultValue={(order.quoteReceiptLines||[]).join('\n')}/></label>
    <p className="quiet">Share the private link with the customer. Saving a revision replaces the previous link.</p>
    <div className="order-actions"><button className="btn primary" disabled={busy}>{order.status==='offered'?'Save revised quote':'Create private quote'}</button>
    {order.status==='offered'&&<button type="button" className="btn outline" disabled={busy} onClick={()=>save('/quote-withdraw',{id:order.id},'Quote withdrawn.')}>Withdraw quote</button>}</div>
  </form>;
}
function ReceiptTemplate({info,save,busy}){
  return <form className="form admin-card" onSubmit={event=>{
    event.preventDefault();
    save('/receipt-template',Object.fromEntries(new FormData(event.currentTarget)),'Receipt template saved.');
  }}>
    <h2>Receipt template</h2>
    <p className="quiet">Add service notes, contact details, or reference labels for new receipts. Payment amounts and tax are recorded separately.</p>
    <label>Extra lines, one per line<textarea name="lines" rows={5} maxLength={500} defaultValue={(info.lines||[]).join('\n')}/></label>
    <label>Footer note<textarea name="footer" rows={3} maxLength={180} defaultValue={info.footer}/></label>
    <button className="btn primary" disabled={busy}>Save receipt template</button>
  </form>;
}
export default function Admin(){
  const [panel,setPanel]=useState('cat');
  const [data,setData]=useState(undefined);
  const [editing,setEditing]=useState('');
  const [feedback,setFeedback]=useState(null);
  const [invoice,setInvoice]=useState(null);
  const [busy,setBusy]=useState(false);
  async function refresh(){
    try{setData(await api(''));}
    catch(error){setData(null);if(error.status!==401)setFeedback({text:error.message,error:true});}
  }
  useEffect(()=>{refresh();},[]);
  async function save(path,fields,message){
    setBusy(true);setFeedback(null);
    try {
      const result=await api(path,fields);
      if(path==='/package')setEditing(result.id);
      if(path==='/payment-request')setInvoice(result);
      const receipt=result.receipt;
      const extra=receipt==='sent'?' Receipt accepted by the email provider.':receipt==='preview'?' Demo receipt recorded.':receipt?' Receipt status: '+receipt+'.':'';
      setFeedback({text:message+extra});
      await refresh();
    } catch(error){setFeedback({text:error.message,error:true});}
    finally{setBusy(false);}
  }
  return <><header><div className="wrap nav"><a className="brand" href="/"><span className="mark" aria-hidden="true"/>RelayWorks</a><div className="actions"><a className="btn outline" href="/">Storefront</a>{data&&<button className="btn outline" onClick={()=>save('/logout',{},'Signed out.')}>Sign out</button>}</div></div></header>
  <main className="wrap admin-main">
    <div className="section-head"><div><h1>Store admin</h1><p>{data?'Manage your service menu, payments and orders.':'Sign in to manage the store.'}</p></div>{data?.demo&&<span className="preview">Demo mode</span>}</div>
    {feedback&&<p className={feedback.error?'error admin-message':'notice admin-message'} role="status">{feedback.text}</p>}
    {data===undefined&&<p className="quiet">Loading…</p>}
    {data===null&&<form className="form admin-card login" onSubmit={event=>{event.preventDefault();save('/login',Object.fromEntries(new FormData(event.currentTarget)),'Signed in.');}}>
      <label>Admin password<input name="password" type="password" autoComplete="current-password" required/></label><button className="btn primary" disabled={busy}>Sign in</button>
    </form>}
    {data&&<>
      <div className="filters">{[['cat','Packages'],['invoice','Payment requests'],['pay','Payment settings'],['tax','GST & receipts'],['orders','Orders & quotes']].map(([value,title])=><button className="filter" aria-pressed={panel===value} key={value} onClick={()=>{setPanel(value);setFeedback(null);}}>{title}</button>)}</div>
      {panel==='invoice'&&<InvoiceForm packages={data.packages.filter(pack=>pack.active)} save={save} busy={busy} result={invoice} ready={data.methods.INR.some(method=>['upi','razorpay'].includes(method))}/>}
      {panel==='cat'&&<div className="admin-grid"><section className="admin-card stack"><h2>Service menu</h2><button className="btn primary" onClick={()=>setEditing('new')}>Add package</button>
        {data.packages.map(item=><button key={item.id} className={'package-row '+(editing===item.id?'selected':'')} onClick={()=>setEditing(item.id)}><strong>{item.name}</strong><span>{item.category}{item.subcategory?' / '+item.subcategory:''}{item.active?'':' · Hidden'}</span></button>)}
      </section><PackageForm key={editing+JSON.stringify(data.packages.find(item=>item.id===editing))} item={data.packages.find(item=>item.id===editing)||empty} categories={[...new Set(data.packages.map(item=>item.category))]} save={save} busy={busy}/></div>}
      {panel==='pay'&&<div className="admin-grid"><div className="admin-card stack"><h2>Enabled methods</h2>{currencies.map(currency=><div key={currency} className="order"><strong>{currency}</strong><span>{data.methods[currency].map(method=>methods[method]).join(', ')||'Quote only'}</span></div>)}<p className="notice">{data.demo?'Receipt email is simulated in demo mode.':data.emailReady?'Receipt email settings are present. Verify delivery with a controlled test.':'Set RESEND_API_KEY and RECEIPT_FROM to enable live payments and receipt email.'}</p><p className="quiet">Configure provider credentials and the sender address on the server.</p></div><div className="stack"><BankForm key={JSON.stringify(data.bank)} info={data.bank} save={save} busy={busy}/><UpiForm key={data.upi.id+Boolean(data.upi.qr)} info={data.upi} save={save} busy={busy}/></div></div>}
      {panel==='tax'&&<div className="admin-grid"><TaxForm key={JSON.stringify(data.tax)} info={data.tax} save={save} busy={busy}/><ReceiptTemplate key={JSON.stringify(data.receipt)} info={data.receipt} save={save} busy={busy}/></div>}
      {panel==='orders'&&<Fulfilment orders={data.orders} save={save} busy={busy}/>}
    </>}
  </main></>;
}
