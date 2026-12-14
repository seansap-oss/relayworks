'use client';
import { useEffect, useRef, useState } from 'react';
import { defaultCheckoutNotice, currencies, money, packageLink } from '../lib/catalog.mjs';
import { states } from '../lib/tax.mjs';
import ShareLink from './share-link.js';

const labels={bank:'Australian bank transfer (PayID / BSB)',upi:'UPI ID or QR',stripe:'Card via Stripe',razorpay:'Razorpay India',demo:'Simulated payment',quote:'Request a quote'};
const status={pending:'Awaiting payment',paid:'Payment received',quote:'Quote requested',offered:'Ready to review','checkout-error':'Checkout unavailable'};
import Image from 'next/image';
import studio from './studio.png';
import './store.css';
async function api(path,body) {
  const response=await fetch('/api/'+path,body===undefined?{cache:'no-store'}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  const data=await response.json();
  if(!response.ok) throw new Error(data.error||'Something went wrong. Try again.');
  return data;
}
function remembered() {
  try { return JSON.parse(localStorage.getItem('relayworks-orders')||'[]'); }
  catch { return []; }
}
function remember(key) {
  try { localStorage.setItem('relayworks-orders',JSON.stringify([...new Set([key,...remembered()])].slice(0,50))); }
  catch { /* The current order remains open. */ }
}
function Brand(){return <a className="brand" href="/"><span className="mark" aria-hidden="true"/>RelayWorks</a>;}
function Currency({value,change}) {
  return <select aria-label="Store currency" className="currency" value={value} onChange={event=>change(event.target.value)}>{currencies.map(code=><option key={code}>{code}</option>)}</select>;
}
function Modal({title,close,children}){
  const modal=useRef(null);
  useEffect(()=>{modal.current.showModal();},[]);
  return <dialog ref={modal} aria-label={title} onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===event.currentTarget)close();}}>
    <div className="dialog-head"><h2>{title}</h2><button className="close" type="button" onClick={close} aria-label="Close">×</button></div>
    <div className="dialog-body">{children}</div>
  </dialog>;
}
function BillingFields({currency}) {
  const [market,setMarket]=useState(currency==='INR'?'IN':currency==='AUD'?'AU':'OTHER');
  return <>
    <label>Billing country<select name="market" value={market} onChange={event=>setMarket(event.target.value)}><option value="AU">Australia</option><option value="IN">India</option><option value="OTHER">Other</option></select></label>
    {market==='IN'&&<IndiaBillingFields/>}
    {market==='AU'&&<label>Customer ABN (optional)<input name="taxId" inputMode="numeric" pattern="[0-9 ]{11,14}" maxLength={14}/></label>}
  </>;
}
function IndiaBillingFields(){
  return <><label>Billing state or union territory<select name="state" required defaultValue=""><option value="" disabled>Select state or territory</option>{states.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>
    <label>Billing address<input name="address" required maxLength={200}/></label><label>Customer GSTIN (optional)<input name="taxId" maxLength={15}/></label></>;
}
function ReceiptEmailFields({secondOnly=false}) {
  return <>{!secondOnly&&<label>Receipt email<input name="email" type="email" required autoComplete="email" maxLength={254}/></label>}
    <label>Second receipt email (optional)<input name="receiptEmail2" type="email" maxLength={254}/></label></>;
}
function CheckoutNotice({text=defaultCheckoutNotice}){
  return text?<p className="quiet" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{text}</p>:null;
}
function Cart({notice,item,currency,options,prices,changeCurrency,indiaBilling,initialNote,initialDomain,available,done}) {
  const quote=item.term==='quote';
  const [selectedMethod,setMethod]=useState('');
  const [feedback,setFeedback]=useState('');
  const [busy,setBusy]=useState(false);
  const method=quote?'quote':options.includes(selectedMethod)?selectedMethod:options[0];
  const price=item.prices[currency];
  const domainOptions=item.domainOptions??item.category==='Domains & DNS';
  async function submit(event) {
    event.preventDefault();
    setBusy(true);setFeedback('');
    try {
      const form=Object.fromEntries(new FormData(event.currentTarget));
      const params=new URLSearchParams(window.location.search);
      const result=await api('order',{...form,guide:params.get('guide'),campaign:params.get('campaign'),packageId:item.id,currency,method,expectedPrice:quote?undefined:price});
      remember(result.token);
      if(result.url) window.location.assign(result.url);
      else done(result.token,result.order);
    } catch(error) {setFeedback(error.message);}
    finally {setBusy(false);}
  }
  return <form className="form" onSubmit={submit}>
    <div className="summary"><strong>{item.name}</strong><strong>{quote?'Custom quote':money(price,currency)}</strong></div>
    {!quote&&prices.length>1&&<label>Currency<select value={currency} onChange={event=>{changeCurrency(event.target.value);setFeedback('');}}>{prices.map(code=><option key={code} value={code}>{money(item.prices[code],code)}</option>)}</select></label>}
    {!quote&&<CheckoutNotice text={notice}/>}
    {(item.description||item.scope?.length||item.providerUrl)&&<details><summary>Service details</summary>
      {item.description&&<p style={{whiteSpace:'pre-wrap'}}>{item.description}</p>}
      {!!item.scope?.length&&<ul className="package-scope">{item.scope.map((entry,index)=><li key={index}>{entry}</li>)}</ul>}
      {item.providerUrl&&<a className="link provider-link" href={item.providerUrl} target="_blank" rel="noopener noreferrer">View recommended provider</a>}
    </details>}
    <label>Your name<input name="name" required autoComplete="name" maxLength={100}/></label>
    <div className="two"><ReceiptEmailFields/></div>
    {domainOptions&&<>
      <label>Domain name<input name="domain" required={!quote} placeholder="yourbusiness.com" maxLength={253} defaultValue={initialDomain}/></label>
      {quote&&<><label>Registration term (years)<input name="years" type="number" min="1" max="10" step="1" placeholder="e.g. 2 or 5"/></label>
      <label>Domain and DNS configuration<textarea name="configuration" rows={3} maxLength={800}/></label></>}
    </>}
    {quote&&<label>Tell us what you need<textarea name="note" required={!domainOptions} rows={4} maxLength={1000} defaultValue={initialNote}/></label>}
    {!quote&&method&&currency==='INR'&&indiaBilling&&item.gstIN>0&&<IndiaBillingFields/>}
    {!quote&&options.length>1&&<label>Payment method<select value={method} onChange={event=>setMethod(event.target.value)}>{options.map(option=><option key={option} value={option}>{labels[option]}</option>)}</select></label>}
    {(!available||!method)&&<p className="notice">{!available?'Checkout is temporarily unavailable.':'Payments in '+currency+' are currently unavailable.'}</p>}
    {feedback&&<p className="error" role="alert">{feedback}</p>}
    <button className="btn primary" disabled={busy||!available||!method}>{busy?'Opening…':quote?'Send quote request':method==='upi'?'Pay with UPI':method==='bank'?'Pay by bank transfer':'Continue to payment'}</button>
  </form>;
}
function QuoteCheckout({order,choice,accessKey,accepted}){
  const [feedback,setFeedback]=useState('');
  const [busy,setBusy]=useState(false);
  const methods=choice?.methods??order.methods;
  const currency=choice?.currency??order.currency;
  if(!methods?.length)return <p className="notice">No payment method is available in {currency} yet.</p>;
  return <form className="form" onSubmit={async event=>{
    event.preventDefault();setBusy(true);setFeedback('');
    try {
      const data=await api('order/accept',{...Object.fromEntries(new FormData(event.currentTarget)),token:accessKey,currency});
      if(data.url)window.location.assign(data.url);
      else accepted(data.order);
    }catch(err){setFeedback(err.message);}
    finally{setBusy(false);}
  }}>
    <label>Payment method<select name="method">{methods.map(method=><option key={method} value={method}>{labels[method]}</option>)}</select></label>
    {order.canAddReceiptEmail?<div className="two"><ReceiptEmailFields secondOnly={!order.needsEmail}/></div>:order.needsEmail&&<label>Receipt email<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>}
    {(choice||!order.items)&&<BillingFields currency={currency}/>}
    {feedback&&<p role="alert" className="error">{feedback}</p>}
    <button className="btn primary" disabled={busy}>{busy?'Opening payment…':order.items?'Continue to payment':'Accept quote and continue to payment'}</button>
  </form>;
}
function CustomerAds({order,accessKey}){
  const [result,setResult]=useState(order);
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState('');
  const remaining=order.adCredits-(result.ads||[]).length;
  return <section className="stack no-print">
    <h3>Your ad drafts · {remaining} of {order.adCredits} left</h3>
    {result.ads?.map((copy,i)=><label key={i}>Ad {i+1}<textarea rows={6} readOnly value={copy} onFocus={e=>e.target.select()}/></label>)}
    {result.inProgress?<p>A draft is processing. Reopen your order to refresh.</p>:remaining>0&&<form className="form" onSubmit={async e=>{
      e.preventDefault();
      const brief=new FormData(e.currentTarget).get('brief');
      setBusy(true);setProblem('');
      try{setResult(await api('order/ad',{brief,token:accessKey}));}
      catch(err){setProblem(err.message);}
      finally{setBusy(false);}
    }}>
      <label>Business, offer and audience<textarea name="brief" required maxLength={600} rows={3} placeholder="Local bakery offering Saturday pickup for families in Sydney"/></label>
      <p className="quiet">Your brief goes to an AI provider. Omit private details. Review the copy before posting. Anyone with your private order link can access these drafts.</p>
      <button className="btn primary" disabled={busy}>{busy?'Writing…':'Create one text ad'}</button>
      {problem&&<p role="alert" className="error">{problem}</p>}
    </form>}
    <ShareLink href={'/?order='+encodeURIComponent(accessKey)} label="Copy private order link"/>
  </section>;
}

function Order({notice,order,accessKey,refresh,error,accepted,preferredCurrency}){
  const [selection,setSelection]=useState('');
  if(!order)return <p className={error?'error':'quiet'}>{error||'Loading order…'}</p>;
  const paid=order.status==='paid';
  const choice=order.choices?.find(option=>option.currency===(selection||preferredCurrency))??order.choices?.[0];
  const currency=choice?.currency??order.currency;
  const amount=choice?.amount??order.amount;
  return <div className="stack">
    <p className="notice"><strong>{status[order.status]}</strong>{paid&&<><br/>RelayWorks has received your payment. We’ll email your product access or next steps to the address you provided as soon as it’s ready.</>}</p>
    {order.choices?.length>1&&<label className="form">Pay in<select aria-label="Payment currency" value={currency} onChange={event=>setSelection(event.target.value)}>{order.choices.map(option=><option key={option.currency} value={option.currency}>{option.currency==='INR'?'Indian rupees (INR)':'Australian dollars (AUD)'}</option>)}</select></label>}
    <div className="receipt"><dl><dt>Order</dt><dd>{order.id}</dd><dt>Service</dt><dd>{order.name}</dd>
      {order.domain&&<ReceiptLine label="Domain" value={order.domain}/>}
      {order.years&&<ReceiptLine label="Requested term" value={order.years+(order.years===1?' year':' years')}/>}
      {(choice?.items??order.items)?.map((item,index)=><ReceiptLine key={index} label={item.name} value={money(item.amount,currency)}/>)}
      {paid&&!!order.tax?.lines.length&&<><dt>Service fee before GST</dt><dd>{money(order.tax.subtotal,currency)}</dd>{order.tax.lines.map(line=><ReceiptLine key={line.label} label={line.label} value={money(line.amount,currency)}/>)}</>}
      {amount!==null&&<><dt>{paid?'Amount received':'Total'}</dt><dd><strong>{money(amount,currency)}</strong></dd></>}
      {paid&&<><dt>Receipt email</dt><dd>{order.receipt==='preview'?'Simulated in demo mode':order.receipt==='sent'?'Accepted by email provider':'Pending delivery'}</dd></>}
    </dl></div>
    {order.status==='offered'&&<>
      <CheckoutNotice text={notice}/>
      {!!order.scope?.length&&<div className="receipt"><strong>Included scope</strong><ul className="package-scope">{order.scope.map((line,index)=><li key={index}>{line}</li>)}</ul></div>}
      <QuoteCheckout key={currency} order={order} choice={choice} accessKey={accessKey} accepted={accepted}/>
    </>}
    {order.bank&&<div className="receipt">
      <h3>Australian bank transfer</h3><p>Check the payee name in your banking app and use the order ID as your reference.</p>
      <dl><dt>Payee</dt><dd>{order.bank.name}</dd>{order.bank.payid&&<><dt>PayID</dt><dd>{order.bank.payid}</dd></>}
      {order.bank.bsb&&<><dt>BSB</dt><dd>{order.bank.bsb}</dd><dt>Account</dt><dd>{order.bank.number}</dd></>}</dl>
    </div>}
    {order.upi&&<div className="receipt"><h3>Pay with UPI</h3><p>Check the payee and amount in your UPI app before paying. Use the order ID as your reference.</p>
      <div className="upi-preview"><img src={'/api/upi-qr?token='+encodeURIComponent(accessKey)} alt="UPI QR for this order" width="164" height="164"/><dl><dt>Payee</dt><dd>{order.upi.name}</dd><dt>UPI ID</dt><dd>{order.upi.id}</dd></dl></div>
      {order.upiUrl&&<div className="order-actions"><a className="btn outline" href={order.upiUrl}>Open UPI app</a></div>}
    </div>}
    {order.adCredits>0&&(paid?<CustomerAds order={order} accessKey={accessKey}/>:<p>Includes {order.adCredits} AI text ad credits after payment.</p>)}
    <div className="order-actions no-print">{paid&&<a className="btn primary" href={'/api/receipt?token='+encodeURIComponent(accessKey)} download>Download receipt PDF</a>}
      {order.paymentRequest&&<a className="btn outline" href={'/api/payment-request?token='+encodeURIComponent(accessKey)+'&currency='+currency} download>Download payment request PDF</a>}
      {order.checkoutUrl&&<a className="btn primary" href={order.checkoutUrl}>Continue to payment</a>}
      {!paid&&['pending','quote'].includes(order.status)&&<button className="btn outline" onClick={refresh}>{order.status==='quote'?'Check quote status':'Check payment status'}</button>}</div>
    {order.status==='pending'&&<ShareLink href={'/?order='+encodeURIComponent(accessKey)} label="Copy private payment link"/>}
    {error&&<p className="error" role="alert">{error}</p>}
  </div>;
}
function ReceiptLine({label,value}){return <><dt>{label}</dt><dd>{value}</dd></>;}
function packageCurrency(item,preferred,methods){
  if(item.term==='quote'||item.prices[preferred])return preferred;
  return currencies.find(code=>item.prices[code]&&methods[code]?.length)||currencies.find(code=>item.prices[code]);
}
function CopyrightShortcut(){
  const hold=useRef(null);
  function stop(){clearTimeout(hold.current);hold.current=null;}
  function start(){if(!hold.current)hold.current=setTimeout(()=>window.location.assign('/admin'),5000);}
  useEffect(()=>stop,[]);
  return <button type="button" className="copyright-shortcut" aria-label="Copyright" onContextMenu={event=>event.preventDefault()}
    onPointerDown={event=>{if(event.button===0)start();}} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onBlur={stop}
    onKeyDown={event=>{if(event.key===' '||event.key==='Enter'){event.preventDefault();start();}}} onKeyUp={stop}>©</button>;
}
export default function Store({initial,blogEnabled}) {
  const [catalog,setCatalog]=useState(initial);
  const [currency,setCurrency]=useState(initial.defaultCurrency);
  const currencyChosen=useRef(false);
  const [category,setCategory]=useState('');
  const [expanded,setExpanded]=useState(false);
  const [subcategory,setSubcategory]=useState('');
  const [panel,setPanel]=useState(null);
  const [domain,setDomain]=useState('');
  const [problem,setProblem]=useState('');
  const [loadMessage,setLoadMessage]=useState('Loading services…');
  useEffect(()=>{
    const params=new URL(window.location.href).searchParams;
    const key=params.get('order');
    const packageId=params.get('package');
    api('catalog').then(result=>{
      const defaultCurrency=result.defaultCurrency||'INR';
      setCatalog(result);
      if(!currencyChosen.current)setCurrency(defaultCurrency);
      if(!key&&packageId){
        const item=result.packages.find(entry=>entry.id===packageId);
        const preferred=currencies.includes(params.get('currency'))?params.get('currency'):defaultCurrency;
        setPanel(current=>current||(item?{type:'cart',item,currency:packageCurrency(item,preferred,result.methods)}:{type:'missing-package'}));
      }
      setLoadMessage('No services in this category.');
    }).catch(e=>setLoadMessage(e.message));
    if(key){
      remember(key);openOrder(key,params.get('currency'));
      window.history.replaceState({},'',window.location.pathname);
    }
  },[]);
  const pendingKey=panel?.type==='order'&&panel.order?.status==='pending'?panel.key:null;
  useEffect(()=>{
    if(!pendingKey)return;
    const timer=setInterval(async ()=>{
      try {
        const order=await api('order?token='+encodeURIComponent(pendingKey));
        setPanel(current=>current?.key===pendingKey?{...current,order,error:''}:current);
      } catch { /* The explicit status button can retry. */ }
    },6000);
    return ()=>clearInterval(timer);
  },[pendingKey]);
  const categories=[...new Set(catalog.packages.map(item=>item.category))];
  const subcategories=[...new Set(catalog.packages.filter(item=>item.category===category).map(item=>item.subcategory).filter(Boolean))];
  const shown=catalog.packages.filter(item=>(!category||item.category===category)&&(!subcategory||item.subcategory===subcategory));
  function choose(item,note='',domain=''){
    if(item)setPanel({type:'cart',item,note,domain,currency:packageCurrency(item,currency,catalog.methods)});
  }
  function closePackage(){
    setPanel(null);
    const url=new URL(window.location.href);
    if(url.searchParams.has('package')){
      url.searchParams.delete('package');url.searchParams.delete('currency');url.searchParams.delete('guide');
      url.searchParams.delete('campaign');
      window.history.replaceState({},'',url.pathname+url.search+url.hash);
    }
  }
  async function openOrder(key,preferredCurrency){
    setPanel(current=>current?.key===key?current:{type:'order',key,preferredCurrency});
    try {
      const order=await api('order?token='+encodeURIComponent(key));
      setPanel(current=>current?.key===key?{...current,order,error:''}:current);
    } catch(e){setPanel(current=>current?.key===key?{...current,error:e.message}:current);}
  }
  async function dashboard(){
    setPanel({type:'dashboard',orders:[]});
    const orders=await Promise.all(remembered().map(async key=>{
      try{return {key,...await api('order?token='+encodeURIComponent(key))};}catch{return null;}
    }));
    const unique=new Map();
    for(const order of orders)if(order&&!unique.has(order.id))unique.set(order.id,order);
    setPanel(current=>current?.type==='dashboard'?{...current,orders:[...unique.values()]}:current);
  }
  const cart=panel?.type==='cart'?panel.item:null;
  const custom=catalog.packages.find(item=>item.id==='custom-it'&&item.term==='quote')||catalog.packages.find(item=>item.term==='quote');
  const condensed=!category&&!expanded&&shown.length>6;
  function resetServices(){setCategory('');setSubcategory('');setExpanded(false);}
  return <><div className="storefront">
   <header><div className="wrap nav"><Brand/>
    <nav className="navlinks" aria-label="Main navigation">
      <a href="#services" onClick={resetServices}>Services</a>
      <a href="#domains">Domains</a>
      {blogEnabled&&<a href="/blog">IT guides</a>}
    </nav>
    <div className="actions"><Currency value={currency} change={value=>{currencyChosen.current=true;setCurrency(value);}}/><button className="btn outline" onClick={dashboard}>Orders</button></div>
   </div></header>
   <main>
    {catalog.demo&&<div className="demo-band">Demo mode · Payments and receipt emails are simulated.</div>}
    <section className="intro wrap">
      <div>
        <h1>One team for <br/><em>your business IT.</em></h1>
        <p>We build custom websites and software, improve your search visibility, and find the right domains and hosting for your budget. We handle setup and ongoing support, too.</p>
        <div className="actions">
          <a className="btn primary" href="#services" onClick={resetServices}>Explore services <span aria-hidden="true">↓</span></a>
          {custom&&<button className="link" onClick={()=>choose(custom)}>Discuss a project ↗</button>}
        </div>
      </div>
      <Image src={studio} alt="Two people reviewing a project on a laptop in a sunlit studio" preload sizes="(max-width: 800px) 95vw, (max-width: 1300px) 50vw, 610px"/>
    </section>
    <section className="wrap catalog" id="services">
    <div className="section-head"><div><h2>Our services</h2><p>Choose a package or request a custom quote.</p></div></div>
    <div className="filters" aria-label="Service categories">{['',...categories].map(name=><button className="filter" key={name} aria-pressed={name===category} onClick={()=>{setCategory(name);setSubcategory('');}}>{name||'All services'}</button>)}</div>
    {subcategories.length>0&&<div className="filters" aria-label="Subcategories">{['',...subcategories].map(name=><button className="filter" key={name} aria-pressed={name===subcategory} onClick={()=>setSubcategory(name)}>{name||'All subcategories'}</button>)}</div>}
    {!shown.length&&<p className="empty">{loadMessage}</p>}
    <div className={condensed?'cards condensed':'cards'}>{shown.map(item=>{
      const code=packageCurrency(item,currency,catalog.methods);
      const price=item.term==='quote'?null:item.prices[code];
      const link=packageLink(item.id,code);
      return <article key={item.id} className="card"><div className="category-label"><span>{item.subcategory||item.category}</span>{item.tier&&<span className={'tier '+item.tier.toLowerCase()}>{item.tier}</span>}</div><h3>{item.name}</h3><p>{item.description}</p>{item.adCredits>0&&<strong>Includes {item.adCredits} AI text ad credits</strong>}
        <div className="price">{price?money(price,code):'Custom quote'} {price&&<small>{item.term==='one-time'?'one-time':'/ '+item.term}</small>}</div>
        <div className="service-actions">
          <a className="btn outline" href={link} onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();choose(item);}} aria-label={(price?'Buy ':'Request a quote for ')+item.name}>{price?'Buy now':'Request a quote'}<span aria-hidden="true">→</span></a>
          <ShareLink href={link} label="Copy link"/>
        </div>
      </article>;
    })}</div>
    {!category&&shown.length>6&&<button className="btn outline expand-services" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer packages':'View all '+shown.length+' packages'}</button>}
    </section>
    <section className="wrap domain" id="domains"><div><h2>Find your domain</h2><p>Share a name. We’ll check availability, recommend a registrar, and help you register, transfer, or connect it.</p></div>
    <div className="form-side"><form onSubmit={event=>{
      event.preventDefault();
      const host=domain.trim().toLowerCase();
      if(!/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)){setProblem('Enter a domain such as yourbusiness.com.');return;}
      const item=catalog.packages.find(entry=>entry.id==='domain');
      if(!item){setProblem('Domain registration is currently unavailable.');return;}
      setProblem('');choose(item,'Please check registration or transfer.',host);
    }}><input aria-label="Domain name" placeholder="yourbusiness.com" value={domain} onChange={event=>setDomain(event.target.value)} required/><button className="btn primary">Continue to domain setup</button></form>
    {problem&&<p className="error" role="alert">{problem}</p>}</div></section>
   </main>
   <footer className="footer"><div className="wrap foot"><Brand/>{blogEnabled&&<a href="/blog">IT guides</a>}<small className="quiet">Prices and service availability are subject to change before order confirmation.</small><div className="quiet"><CopyrightShortcut/> RelayWorks</div></div></footer>
   </div>
   {cart&&<Modal close={closePackage} title={cart.term==='quote'?'Request a quote':'Checkout'}><Cart notice={catalog.checkoutNotice} key={cart.id} item={cart} currency={panel.currency} prices={currencies.filter(code=>cart.prices[code])} options={catalog.methods[panel.currency]||[]} indiaBilling={catalog.indiaBilling} changeCurrency={code=>setPanel({...panel,currency:code})} initialNote={panel.note} initialDomain={panel.domain} available={!catalog.preview} done={(key,order)=>{closePackage();setPanel({type:'order',key,order});}}/></Modal>}
   {panel?.type==='missing-package'&&<Modal close={closePackage} title="Package unavailable"><p>This package is no longer listed. Browse current services below.</p></Modal>}
   {panel?.type==='order'&&<Modal close={()=>setPanel(null)} title={panel.order?.status==='paid'?'Payment receipt':panel.order?.status==='pending'?'Payment':'Order details'}><Order notice={catalog.checkoutNotice} key={panel.key} order={panel.order} accessKey={panel.key} error={panel.error} preferredCurrency={panel.preferredCurrency} refresh={()=>openOrder(panel.key)} accepted={order=>setPanel({...panel,order})}/></Modal>}
   {panel?.type==='dashboard'&&<Modal close={()=>setPanel(null)} title="Your orders"><div className="stack">{panel.orders.length?panel.orders.map(order=><div className="order" key={order.key}><div><strong>{order.name}</strong><div className="quiet">{status[order.status]} · {order.id}</div></div><button className="btn outline" onClick={()=>openOrder(order.key)}>View</button></div>):<p className="empty">Orders placed in this browser appear here.</p>}</div></Modal>}
  </>;
}
