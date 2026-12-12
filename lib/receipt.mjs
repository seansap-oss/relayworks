import PDFDocument from 'pdfkit';
import { resolve } from 'node:path';
import { money } from './catalog.mjs';
import { details } from './db.mjs';

const regular=resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff');
const bold=resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff');
const devanagari=resolve('node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff');
const values={bank:'Australian bank transfer',upi:'UPI direct transfer',stripe:'Card via Stripe',razorpay:'Razorpay',demo:'Demo payment'};
export function receiptPdf(order) {
  return renderPdf(order);
}
export function paymentRequestPdf(order,url) {
  return renderPdf(order,url);
}
function renderPdf(order,paymentUrl) {
  const data=details(order);
  const tax=data.tax||{subtotal:data.amount,lines:[]};
  const title=paymentUrl?'Payment request':tax.taxInvoice?'Tax invoice / Payment receipt':'Payment receipt';
  const stamp=new Date(paymentUrl?order.created_at:order.paid_at);
  const doc=new PDFDocument({size:'A4',margin:45,info:{Title:'RelayWorks '+title+' '+order.id,Author:'RelayWorks',CreationDate:stamp,ModDate:stamp}});
  const chunks=[];
  return new Promise((resolvePdf,reject)=>{
    doc.on('data',chunk=>chunks.push(chunk));doc.on('end',()=>resolvePdf(Buffer.concat(chunks)));doc.on('error',reject);
    const width=doc.page.width;
    const area=width-90;
    function font(value,emphasis=false){
      return process.env.RECEIPT_FONT||(/[\u0900-\u097F]/u.test(value)?devanagari:emphasis?bold:regular);
    }
    function line(value,size=10,color='#385075',emphasis=false){
      const text=String(value);
      doc.font(font(text,emphasis)).fontSize(size).fillColor(color).text(text,45,doc.y,{width:area});
    }
    doc.rect(0,0,width,148).fill('#132b53');
    doc.save().rotate(-6,{origin:[59,53]});
    doc.roundedRect(45,39,28,28,7).fill('#3c69e6');
    doc.roundedRect(52,47,14,3.6,1.7).fill('#ffffff');
    doc.roundedRect(56,54,10,3.6,1.7).fill('#ffffff');
    doc.restore();
    doc.font(bold).fontSize(24).fillColor('#ffffff').text('RelayWorks',84,36,{width:area-39});
    doc.y=74;
    line(title,15,'#ffffff',true);
    line(order.id+(order.receipt_id==='preview'||process.env.DEMO_MODE==='1'?'  |  DEMO - NO PAYMENT COLLECTED':''),10,'#d5e6ff');
    doc.y=173;
    const localDate=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:data.billing?.market==='IN'?'Asia/Kolkata':data.billing?.market==='AU'?'Australia/Sydney':'UTC'}).format(stamp);
    line((paymentUrl?'Issued on ':'Issued and paid on ')+localDate,11,'#102343',true);
    if(paymentUrl)line('Payment pending. This document is not a tax invoice.');
    doc.moveDown(.8);
    line('From',9,'#174cce',true);
    line(tax.seller?.name||'RelayWorks');
    if(tax.seller){line(tax.seller.address);line((tax.taxInvoice?'ABN ':'GSTIN ')+tax.seller.id);}
    doc.moveDown(.65);
    line('Billed to',9,'#174cce',true);
    line(data.customer||data.email);
    if(data.email)line(data.email);
    if(data.billing?.address)line(data.billing.address);
    if(data.billing?.taxId)line((data.billing.market==='IN'?'GSTIN ':'ABN ')+data.billing.taxId);
    if(tax.place)line('Place of supply: '+tax.place);
    doc.moveDown(.85);
    line(paymentUrl?'Services quoted':'Service purchased',9,'#174cce',true);
    line(data.name+(data.tier?' - '+data.tier:''),14,'#102343',true);
    if(!data.invoiceItems)line('Quantity: 1  |  RelayWorks service fee'+(data.term==='month'?' for one month':data.term==='year'?' for one year':''));
    if(tax.sac)line('SAC: '+tax.sac);
    if(data.domain)line('Domain: '+data.domain+(data.years?' | Requested term: '+data.years+(data.years===1?' year':' years'):''));
    doc.moveDown(.85);
    function amountRow(label,amount,total=false) {
      doc.font(font(label,total)).fontSize(total?13:11);
      const height=Math.max(22,doc.heightOfString(label,{width:area-140})+7);
      if(doc.y+height+14>doc.page.height-45)doc.addPage();
      const top=doc.y;
      if(total)doc.roundedRect(45,top-5,area,32,6).fill('#eaf2ff');
      const formatted=money(amount,data.currency);
      doc.font(font(label,total)).fontSize(total?13:11).fillColor('#102343').text(label,55,top,{width:area-140});
      doc.font(font(formatted,total)).text(formatted,45+area-139,top,{width:126,align:'right'});
      doc.y=top+(total?38:height);
    }
    if(data.invoiceItems&&(tax.lines.length||data.invoicePrices))line('Line amounts include applicable GST.',9);
    for(const item of data.invoiceItems||[])amountRow(item.name+(item.sac?' (SAC '+item.sac+')':''),item.amount);
    if(tax.lines.length){
      amountRow('Service fee before GST',tax.subtotal);
      for(const item of tax.lines)amountRow(item.label,item.amount);
    }
    amountRow(paymentUrl?'Total due':'Total received',data.amount,true);
    if(paymentUrl){
      if(data.invoicePrices&&!data.tax)line('Applicable GST is itemised after billing details are entered.',9);
      doc.font(bold).fontSize(11).fillColor('#174cce').text('Open your private RelayWorks payment link',45,doc.y,{width:area,link:paymentUrl,underline:true});
    }else line('Payment method: '+(values[data.method]||'Online payment'));
    doc.moveDown(.8);
    if(data.receiptLines?.length){
      line('Service notes',10,'#174cce',true);
      for(const note of data.receiptLines)line(note);
      doc.moveDown(.6);
    }
    if(data.offerVersion&&data.scope?.length){
      line('Quoted scope',10,'#174cce',true);
      for(const entry of data.scope)line(entry);
      doc.moveDown(.6);
    }
    line(paymentUrl?'The paid receipt will be available after RelayWorks verifies the payment.':data.receiptFooter||'Thank you. We will email your product access or next steps to the address you provided.',10);
    doc.end();
  });
}
