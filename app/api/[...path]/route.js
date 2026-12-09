import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { currencies, starter } from '../../../lib/catalog.mjs';
import { all, audit, bank, details, get, limited, orderById, packages, run, saveSetting, setting, storageAvailable } from '../../../lib/db.mjs';
import { confirmedEvent, hostedCheckout, markPaid, methods, sendReceipt, verifyEvent } from '../../../lib/payments.mjs';
import { admin, demo, hash, origin, session, token, validPassword } from '../../../lib/security.mjs';
import { stateName, taxSettings, taxSnapshot } from '../../../lib/tax.mjs';
import { orderQr, validUpiId, verifyUploadedQr } from '../../../lib/upi.mjs';
import { receiptPdf } from '../../../lib/receipt.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(value,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const error=(message,status=400)=>json({error:message},status);
const str=(value,max=120)=>typeof value==='string'?value.trim().slice(0,max):'';
const lines=(value,count,width)=>str(value,2500).split(/\r?\n/).map(line=>line.trim().slice(0,width)).filter(Boolean).slice(0,count);
const emailOk=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const publicOrder=row=>{
  const data=details(row);
  return {id:row.id,name:data.name,status:row.status,amount:data.amount,currency:data.currency,term:data.term,domain:data.domain,years:data.years,
    method:data.method,bank:row.status==='pending'?data.bank:undefined,upi:row.status==='pending'?data.upi:undefined,
    tax:data.tax?{subtotal:data.tax.subtotal,lines:data.tax.lines}:undefined,paidAt:row.paid_at,
    receipt:row.receipt_id?(row.receipt_id==='preview'?'preview':'sent'):'pending'};
};
const validToken=value=>/^[\w-]{43}$/.test(value||'');
function client(req) {
  return hash(req.headers.get('x-real-ip')||req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()||'local');
}
async function enabled() {
  return Object.fromEntries(await Promise.all(currencies.map(async currency=>[currency,await methods(currency)])));
}
export async function GET(req,{params}) {
  const path=(await params).path.join('/');
    if(!storageAvailable()){
    if(path==='catalog')return json({packages:starter,methods:{},preview:true,demo:false});
    return error('Connect a persistent database to enable checkout and admin.',503);
  }
  if(path==='catalog') return json({packages:(await packages()).filter(item=>item.active),methods:await enabled(),demo:demo()});
  if(['order','receipt','upi-qr'].includes(path)) {
    const key=req.nextUrl.searchParams.get('token');
    if(!validToken(key)) return error('Order not found.',404);
    const row=await get('SELECT * FROM orders WHERE token=?',hash(key));
    if(!row) return error('Order not found.',404);
    if(path==='order') return json(publicOrder(row));
    if(path==='receipt'&&row.status==='paid') {
      const pdf=await receiptPdf(row);
      return new Response(new Uint8Array(pdf),{headers:{
        'Content-Type':'application/pdf','Cache-Control':'private, no-store',
        'Content-Disposition':'attachment; filename="RelayWorks-'+row.id+'.pdf"'
      }});
    }
    const data=details(row);
    if(path==='upi-qr'&&row.status==='pending'&&data.method==='upi') {
      return new Response(new Uint8Array(await orderQr(row,data)),{headers:{
        'Content-Type':'image/png','Cache-Control':'private, no-store'
      }});
    }
    return error('This document is not available.',404);
  }
  if(path==='admin') {
    if(!admin(req)) return error('Sign in to continue.',401);
    const orders=(await all('SELECT * FROM orders ORDER BY created_at DESC LIMIT 100')).map(row=>({
      ...publicOrder(row),...details(row),id:row.id,status:row.status,paidAt:row.paid_at,
      receipt:row.receipt_id?(row.receipt_id==='preview'?'preview':'sent'):'pending'
    }));
    return json({packages:await packages(),bank:await bank(),upi:await setting('upi'),tax:await setting('tax'),receipt:await setting('receipt'),orders,methods:await enabled(),demo:demo()});
  }
  return error('Page not found.',404);
}
function validatePackage(body) {
  const pack={id:str(body.id,80)||randomUUID(),name:str(body.name,90),category:str(body.category,60),
    subcategory:str(body.subcategory,60),description:str(body.description,650),term:body.term,active:body.active===true,prices:{},
    tier:str(body.tier,20),gstAU:body.gstAU===true,gstIN:body.gstIN??0,sac:str(body.sac,8),
    domainOptions:body.domainOptions===true,scope:lines(body.scope,8,110),receiptLines:lines(body.receiptLines,5,100),
    providerUrl:str(body.providerUrl,450)};
  if(pack.providerUrl){
    try {
      const url=new URL(pack.providerUrl);
      if(url.protocol!=='https:'||url.username||url.password)return null;
      pack.providerUrl=url.href;
    } catch {return null;}
  }
  if(!pack.name||!pack.category||!pack.description||!['one-time','month','year','quote'].includes(pack.term)||!/^[a-z0-9-]+$/.test(pack.id)) return null;
  if(!['','Basic','Medium','Custom'].includes(pack.tier)||!Number.isInteger(pack.gstIN)||pack.gstIN<0||pack.gstIN>4000||
    (pack.gstIN&&!/^\d{4,8}$/.test(pack.sac))) return null;
  for(const currency of currencies){
    const amount=body.prices?.[currency] ?? null;
    if(amount!==null&&(!Number.isSafeInteger(amount)||amount<1||amount>100000000)) return null;
    pack.prices[currency]=pack.term==='quote'?null:amount;
  }
  if(pack.term!=='quote'&&Object.values(pack.prices).every(amount=>amount===null)) return null;
  return pack;
}
async function order(req,body) {
  if(await limited('orders:'+client(req),18,600)) return error('Please try again later.',429);
  const packageId=str(body.packageId,80);
  const item=(await packages()).find(x=>x.id===packageId&&x.active);
  const currency=body.currency;
  const email=str(body.email,254);
  const name=str(body.name,100);
  if(!item||!currencies.includes(currency)||!emailOk(email)||!name) return error('Check the package and your contact details.');
  const note=str(body.note,1000);
  const wantsDomain=item.domainOptions??item.category==='Domains & DNS';
  const domain=wantsDomain?str(body.domain,253).toLowerCase():'';
  const years=wantsDomain&&body.years?Number(body.years):null;
  const configuration=wantsDomain?str(body.configuration,800):'';
  if(domain&&!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))return error('Enter a valid domain name.');
  if(years!==null&&(!domain||!Number.isInteger(years)||years<1||years>10))return error('Enter the domain and a registration term of 1–10 years.');
  const quote=item.term==='quote'||body.method==='quote';
  const amount=quote?null:item.prices[currency];
  if(quote&&!note&&!domain&&!configuration) return error('Describe your request.');
  if(!quote&&(!amount||!(await methods(currency)).includes(body.method))) return error('This payment option is unavailable.');
  const mode=quote?'quote':body.method;
  const id='RW-'+randomUUID().replace(/-/g,'').slice(0,16).toUpperCase();
  const key=token();
  const billing={market:str(body.market,5)||'OTHER',state:str(body.state,2),address:str(body.address,200),taxId:str(body.taxId,20).toUpperCase().replace(/\s/g,'')};
  if(!['AU','IN','OTHER'].includes(billing.market)||(billing.state&&!stateName(billing.state))) return error('Check the billing country and region.');
  let tax;
  if(!quote) {
    try {tax=taxSnapshot(item,amount,currency,billing,await setting('tax'));}
    catch(err){return error(err.message);}
  }
  const upi=mode==='upi'?await setting('upi'):null;
  const template=await setting('receipt');
  const data={product:item.id,name:item.name,tier:item.tier,term:item.term,currency,amount,email,customer:name,note,method:mode,billing,tax,
    domain,years,configuration,scope:item.scope,receiptLines:[...(item.receiptLines||[]),...(template.lines||[])],receiptFooter:template.footer,
    bank:mode==='bank'?await bank():undefined,upi:upi?{id:upi.id,name:upi.name}:undefined};
  await run('INSERT INTO orders(id,token,data,status,created_at) VALUES (?,?,?,?,?)',id,hash(key),JSON.stringify(data),quote?'quote':'pending',new Date().toISOString());
  if(mode==='stripe'||mode==='razorpay') {
    try {
      return json({token:key,url:await hostedCheckout(id,key,data)},201);
    } catch {
      await run("UPDATE orders SET status='checkout-error' WHERE id=? AND provider_id IS NULL",id);
      return error('Payment checkout could not start. No payment was accepted by RelayWorks.',502);
    }
  }
  return json({token:key,order:publicOrder(await orderById(id))},201);
}
async function webhook(req,provider) {
  if(demo()) return error('Unavailable in demo mode.',404);
  const raw=await req.text();
  if(raw.length>262144) return error('Payload too large.',413);
  const event=verifyEvent(provider,req,raw);
  if(!event) return error('Invalid signature.',400);
  const payment=await confirmedEvent(provider,event);
  if(!payment) return json({received:true});
  try {
    await markPaid(payment.id,payment.credit);
    const result=await sendReceipt(payment.id);
    return result==='retry'?error('Receipt delivery pending.',503):json({received:true});
  } catch {
    return error('Payment could not be reconciled.',409);
  }
}
export async function POST(req,{params}) {
  const path=(await params).path.join('/');
  if(!storageAvailable()) return error('Connect a persistent database to enable checkout and admin.',503);
  if(path==='webhook/stripe'||path==='webhook/razorpay') {
    try {return await webhook(req,path.split('/')[1]);}
    catch {return error('Invalid webhook payload.');}
  }
  if(req.headers.get('origin')!==origin()) return error('Request origin is not allowed.',403);
  let body;
  try {
    const raw=await req.text();
    if(raw.length>(path==='admin/upi'?145000:20000)) return error('Request too large.',413);
    body=JSON.parse(raw);
    if(!body||typeof body!=='object'||Array.isArray(body)) return error('Invalid request.');
  } catch {return error('Invalid request.');}
  if(path==='admin/login') {
    if(await limited('login:'+client(req),8,900)) return error('Too many sign-in attempts. Try again later.',429);
    if(!validPassword(body.password)) return error('Sign-in failed.',401);
    const response=json({ok:true});
    response.cookies.set('rw_admin',session(),{httpOnly:true,secure:origin().startsWith('https:'),sameSite:'strict',path:'/',maxAge:28800});
    return response;
  }
  if(path==='admin/logout') {
    const response=json({ok:true});
    response.cookies.delete('rw_admin');
    return response;
  }
  if(path==='order') return order(req,body);
  if(!path.startsWith('admin/')) return error('Page not found.',404);
  if(!admin(req)) return error('Sign in to continue.',401);
  if(path==='admin/package') {
    const pack=validatePackage(body);
    if(!pack) return error('Enter a name, category, description and valid prices.');
    await run('INSERT INTO packages VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',pack.id,JSON.stringify(pack));
    await audit('package saved',pack.id);
    return json(pack);
  }
  if(path==='admin/bank') {
    if(await limited('bank:'+client(req),8,900)) return error('Please try again later.',429);
    if(!validPassword(body.password)) return error('Enter the current admin password.',403);
    const account={name:str(body.name),payid:str(body.payid),bsb:str(body.bsb).replace(/[- ]/g,''),number:str(body.number)};
    if((account.payid||account.bsb||account.number)&&!account.name) return error('Enter the registered payee name.');
    if((account.bsb||account.number)&&(!/^\d{6}$/.test(account.bsb)||!/^\d{5,10}$/.test(account.number))) return error('Enter a six-digit BSB and a valid account number.');
    if(account.name&&!account.payid&&!account.bsb) return error('Enter a PayID or BSB and account number, or clear all fields to disable transfers.');
    await saveSetting('bank',account);
    await audit('bank details changed','AUD payments');
    return json({ok:true});
  }
  if(path==='admin/receipt-template'){
    await saveSetting('receipt',{lines:lines(body.lines,5,100),footer:str(body.footer,180)});
    await audit('receipt template updated','receipt');
    return json({ok:true});
  }
  if(path==='admin/upi'||path==='admin/tax') {
    if(await limited('settings:'+client(req),15,900)) return error('Please try again later.',429);
    if(!validPassword(body.password)) return error('Enter the current admin password.',403);
    try {
      if(path==='admin/tax') {
        await saveSetting('tax',taxSettings(body,str));
        await audit('tax profiles changed','GST');
      } else {
        const name=str(body.name,82);
        const id=str(body.upiId,158);
        const previous=await setting('upi');
        if((name||id)&&(!name||!validUpiId(id))) return error('Enter the registered payee name and a valid UPI ID.');
        const qr=body.clearQr||!id?'':body.qr||(previous.id===id?previous.qr:'')||'';
        if(qr)verifyUploadedQr(qr,id);
        await saveSetting('upi',{name,id,qr});
        await audit('UPI details changed','INR payments');
      }
    } catch(err) {return error(err.message);}
    return json({ok:true});
  }
  if(path==='admin/verify'||path==='admin/receipt') {
    const row=await orderById(str(body.id));
    if(!row) return error('Order not found.',404);
    if(path==='admin/verify') {
      const data=details(row);
      if(row.status!=='pending'||!['bank','upi','demo'].includes(data.method)) return error('This order cannot be manually verified.',409);
      const reference=str(body.credit,120);
      if(reference.length<4||body.amount!==data.amount||body.currency!==data.currency) return error('Match the received amount, currency and credit reference.');
      try {
        if(!await markPaid(row.id,data.method+':'+reference.toUpperCase()))return error('This payment has already been verified.',409);
      }
      catch {return error('That credit reference has already been used.',409);}
      await audit('payment verified',row.id);
    }
    return json({receipt:await sendReceipt(row.id)});
  }
  return error('Page not found.',404);
}
