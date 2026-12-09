import PDFDocument from 'pdfkit';
import { resolve } from 'node:path';
import { money } from './catalog.mjs';
import { details } from './db.mjs';

const regular=resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff');
const bold=resolve('node_modules/@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff');
const devanagari=resolve('node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff');
const values={bank:'Australian bank transfer',upi:'UPI direct transfer',stripe:'Card via Stripe',razorpay:'Razorpay',demo:'Demo payment'};
export function receiptPdf(order) {
  const data=details(order);
  const tax=data.tax||{subtotal:data.amount,lines:[]};
  const title=tax.taxInvoice?'Tax invoice / Payment receipt':'Payment receipt';
  const stamp=new Date(order.paid_at);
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
    doc.y=37;
    line('RelayWorks',24,'#ffffff',true);
    line(title,15,'#ffffff',true);
    line(order.id+(order.receipt_id==='preview'||process.env.DEMO_MODE==='1'?'  |  DEMO - NO PAYMENT COLLECTED':''),10,'#d5e6ff');
    doc.y=173;
    const localDate=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:data.billing?.market==='IN'?'Asia/Kolkata':data.billing?.market==='AU'?'Australia/Sydney':'UTC'}).format(stamp);
    line('Issued and paid on '+localDate,11,'#102343',true);
    doc.moveDown(.8);
    line('From',9,'#174cce',true);
    line(tax.seller?.name||'RelayWorks');
    if(tax.seller){line(tax.seller.address);line((tax.taxInvoice?'ABN ':'GSTIN ')+tax.seller.id);}
    doc.moveDown(.65);
    line('Billed to',9,'#174cce',true);
    line(data.customer||data.email);
    line(data.email);
    if(data.billing?.address)line(data.billing.address);
    if(data.billing?.taxId)line((data.billing.market==='IN'?'GSTIN ':'ABN ')+data.billing.taxId);
    if(tax.place)line('Place of supply: '+tax.place);
    doc.moveDown(.85);
    line('Service purchased',9,'#174cce',true);
    line(data.name+(data.tier?' - '+data.tier:''),14,'#102343',true);
    line('Quantity: 1  |  RelayWorks service fee'+(data.term==='month'?' for one month':data.term==='year'?' for one year':''));
    if(tax.sac)line('SAC: '+tax.sac);
    if(data.domain)line('Domain: '+data.domain+(data.years?' | Requested term: '+data.years+(data.years===1?' year':' years'):''));
    doc.moveDown(.85);
    function amountRow(label,amount,total=false) {
      const top=doc.y;
      if(total)doc.roundedRect(45,top-5,area,32,6).fill('#eaf2ff');
      const formatted=money(amount,data.currency);
      doc.font(font(label,total)).fontSize(total?13:11).fillColor('#102343').text(label,55,top,{width:area-140});
      doc.font(font(formatted,total)).text(formatted,45+area-139,top,{width:126,align:'right'});
      doc.y=top+(total?38:22);
    }
    if(tax.lines.length){
      amountRow('Service fee before GST',tax.subtotal);
      for(const item of tax.lines)amountRow(item.label,item.amount);
    }
    amountRow('Total received',data.amount,true);
    line('Payment method: '+(values[data.method]||'Online payment'));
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
    line(data.receiptFooter||'Thank you. We will email your product access or next steps to the address you provided.',10);
    doc.end();
  });
}
