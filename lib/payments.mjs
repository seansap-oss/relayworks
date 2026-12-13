import { credentials } from './integrations.mjs';
import { bank, run, details, orderById, setting } from './db.mjs';
import { money } from './catalog.mjs';
import { demo, origin, same, sign } from './security.mjs';
import { receiptPdf } from './receipt.mjs';

export const emailReady=()=>Boolean(credentials().RESEND_API_KEY&&credentials().RECEIPT_FROM);
const stripeReady=()=>Boolean(credentials().STRIPE_SECRET_KEY&&credentials().STRIPE_WEBHOOK_SECRET);
const razorpayReady=()=>Boolean(credentials().RAZORPAY_KEY_ID&&credentials().RAZORPAY_KEY_SECRET&&credentials().RAZORPAY_WEBHOOK_SECRET&&credentials().RAZORPAY_ACCOUNT_ID);
export async function methods(currency) {
  const choices=[];
  const account=await bank();
  if(currency==='AUD'&&account.name&&(account.payid||(account.bsb&&account.number))) choices.push('bank');
  const upi=await setting('upi');
  if(currency==='INR'&&upi.name&&upi.id) choices.push('upi');
  if(!demo() && ['AUD','USD','EUR'].includes(currency) && stripeReady()) choices.push('stripe');
  if(!demo() && currency==='INR' && razorpayReady()) choices.push('razorpay');
  if(demo()) choices.push('demo');
  return choices;
}
async function api(url,auth,body,headers={}) {
  const response=await fetch(url,{
    method:'POST',cache:'no-store',signal:AbortSignal.timeout(12000),
    headers:{Authorization:auth,'Content-Type':body instanceof URLSearchParams?'application/x-www-form-urlencoded':'application/json',...headers},
    body:body instanceof URLSearchParams?body:JSON.stringify(body)
  });
  if(!response.ok) throw new Error('Provider request failed: '+response.status);
  return response.json();
}
export async function subscriptionLink(id,amount,currency){
  if(demo()||!stripeReady())throw new Error('Stripe unavailable');
  const auth='Bearer '+credentials().STRIPE_SECRET_KEY;
  const create=(path,fields)=>api('https://api.stripe.com/v1/'+path,auth,new URLSearchParams(fields),{
    'Idempotency-Key':'relayworks/'+id+'/'+path
  });
  const price=await create('prices',{
    currency:currency.toLowerCase(),unit_amount:String(amount),'recurring[interval]':'month',
    'product_data[name]':'RelayWorks Growth · Monthly SEO service'
  });
  if(!price.id||price.unit_amount!==amount||price.currency!==currency.toLowerCase()||price.recurring?.interval!=='month')throw new Error('Unexpected price');
  const link=await create('payment_links',{
    'line_items[0][price]':price.id,'line_items[0][quantity]':'1','subscription_data[metadata][project]':id
  });
  if(!link.active||!/^https:\/\/buy\.stripe\.com\/[a-zA-Z0-9_-]+$/.test(link.url))throw new Error('Unexpected Stripe URL');
  return link.url;
}

export async function hostedCheckout(id,token,data) {
  const returnUrl=origin()+'/?order='+encodeURIComponent(token);
  let result;
  if(data.method==='stripe') {
    const body=new URLSearchParams({
      mode:'payment',success_url:returnUrl,cancel_url:returnUrl,
      customer_email:data.email,client_reference_id:id,
      'payment_method_types[0]':'card','line_items[0][quantity]':'1',
      'line_items[0][price_data][currency]':data.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]':String(data.amount),
      'line_items[0][price_data][product_data][name]':data.name,
      'metadata[order_id]':id,'adaptive_pricing[enabled]':'false'
    });
    result=await api('https://api.stripe.com/v1/checkout/sessions','Bearer '+credentials().STRIPE_SECRET_KEY,body,{'Idempotency-Key':data.offerVersion?id+'/'+data.offerVersion:id});
  } else {
    const auth=Buffer.from(credentials().RAZORPAY_KEY_ID+':'+credentials().RAZORPAY_KEY_SECRET).toString('base64');
    result=await api('https://api.razorpay.com/v1/payment_links','Basic '+auth,{
      amount:data.amount,currency:'INR',reference_id:id,accept_partial:false,
      description:data.name,customer:{email:data.email},notify:{email:false,sms:false},
      reminder_enable:false,callback_url:returnUrl,callback_method:'get'
    });
  }
  const checkout=new URL(data.method==='stripe'?result.url:result.short_url);
  const hosts=data.method==='stripe'?['checkout.stripe.com']:['rzp.io','razorpay.com','pages.razorpay.com'];
  if(checkout.protocol!=='https:'||!hosts.includes(checkout.hostname)||!result.id) throw new Error('Unexpected checkout response');
  await run('UPDATE orders SET provider_id=?,data=? WHERE id=?',result.id,JSON.stringify({...data,checkoutUrl:checkout.href}),id);
  return checkout.href;
}
export function verifyEvent(provider,req,raw) {
  if(provider==='stripe') {
    const header=req.headers.get('stripe-signature') ?? '';
    const fields=header.split(',').map(part=>part.split('='));
    const time=fields.find(([key])=>key==='t')?.[1];
    const secret=credentials().STRIPE_WEBHOOK_SECRET;
    if(!secret||!time||!/^\d+$/.test(time)||Math.abs(Date.now()/1000-Number(time))>300||
      !fields.some(([key,value])=>key==='v1'&&same(value,sign(secret,time+'.'+raw)))) return null;
  } else {
    const secret=credentials().RAZORPAY_WEBHOOK_SECRET;
    if(!secret||!same(req.headers.get('x-razorpay-signature'),sign(secret,raw))) return null;
  }
  return JSON.parse(raw);
}
export async function confirmedEvent(provider,event) {
  if(provider==='stripe') {
    const payment=event.data?.object;
    if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)||payment?.payment_status!=='paid') return;
    const order=await orderById(payment.client_reference_id);
    if(!order||order.provider_id!==payment.id||!payment.payment_intent) return;
    const data=details(order);
    if(data.method!=='stripe'||data.amount!==payment.amount_total||data.currency.toLowerCase()!==payment.currency) return;
    return {id:order.id,credit:'stripe:'+payment.payment_intent};
  }
  const link=event.payload?.payment_link?.entity;
  const payment=event.payload?.payment?.entity;
  if(event.event!=='payment_link.paid'||event.account_id!==credentials().RAZORPAY_ACCOUNT_ID||
     link?.status!=='paid'||payment?.status!=='captured'||!payment.id) return;
  const order=await orderById(link.reference_id);
  if(!order||order.provider_id!==link.id) return;
  const data=details(order);
  if(data.method!=='razorpay'||link.amount_paid!==data.amount||payment.amount!==data.amount||
    link.currency!==data.currency||payment.currency!==data.currency) return;
  return {id:order.id,credit:'razorpay:'+payment.id};
}
export async function markPaid(id,credit) {
  return (await run("UPDATE orders SET status='paid',credit=?,paid_at=? WHERE id=? AND status='pending'",credit,new Date().toISOString(),id))===1;
}
export async function sendReceipt(id) {
  const order=await orderById(id);
  if(order?.status!=='paid') return 'pending';
  if(order.receipt_id) return demo()?'preview':'sent';
  if(demo()) {
    await run("UPDATE orders SET receipt_id='preview' WHERE id=?",id);
    return 'preview';
  }
  if(!credentials().RESEND_API_KEY||!credentials().RECEIPT_FROM) return 'unconfigured';
  // Keep all retries within the provider's idempotency window.
  if(order.receipt_attempt && Date.now()-Date.parse(order.receipt_attempt)>23*60*60*1000) return 'needs review';
  const data=details(order);
  await run('UPDATE orders SET receipt_attempt=COALESCE(receipt_attempt,?) WHERE id=?',new Date().toISOString(),id);
  const text=[
    'RelayWorks has received your payment. Thank you for your order.',
    'Order: '+id,'Service: '+data.name,'Amount received: '+money(data.amount,data.currency),
    ...(data.tax?.lines||[]).map(line=>line.label+': '+money(line.amount,data.currency)),
    'We’ll email your product access or next steps to the address you provided as soon as it’s ready.',
    'RelayWorks'
  ].join('\n\n');
  try {
    const pdf=await receiptPdf(order);
    const result=await api('https://api.resend.com/emails','Bearer '+credentials().RESEND_API_KEY,{
      from:'RelayWorks <'+credentials().RECEIPT_FROM+'>',to:[data.email],...(data.receiptEmail2?{cc:[data.receiptEmail2]}:{}),
      subject:'RelayWorks payment receipt · '+id,text,
      attachments:[{filename:'RelayWorks-'+id+'.pdf',content:pdf.toString('base64')}]
    },{'Idempotency-Key':'relayworks/receipt/'+id});
    if(!result.id) return 'retry';
    await run('UPDATE orders SET receipt_id=? WHERE id=?',result.id,id);
    return 'sent';
  } catch {
    return 'retry';
  }
}
