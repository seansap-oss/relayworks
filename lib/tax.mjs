export const states = [
  ['01','Jammu and Kashmir'],['02','Himachal Pradesh'],['03','Punjab'],['04','Chandigarh'],['05','Uttarakhand'],['06','Haryana'],['07','Delhi'],['08','Rajasthan'],['09','Uttar Pradesh'],['10','Bihar'],['11','Sikkim'],['12','Arunachal Pradesh'],['13','Nagaland'],['14','Manipur'],['15','Mizoram'],['16','Tripura'],['17','Meghalaya'],['18','Assam'],['19','West Bengal'],['20','Jharkhand'],['21','Odisha'],['22','Chhattisgarh'],['23','Madhya Pradesh'],['24','Gujarat'],['26','Dadra and Nagar Haveli and Daman and Diu'],['27','Maharashtra'],['29','Karnataka'],['30','Goa'],['31','Lakshadweep'],['32','Kerala'],['33','Tamil Nadu'],['34','Puducherry'],['35','Andaman and Nicobar Islands'],['36','Telangana'],['37','Andhra Pradesh'],['38','Ladakh']
];
export const stateName=code=>states.find(([id])=>id===code)?.[1];
export const isGstin=value=>/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)&&Boolean(stateName(value.slice(0,2)));
const isAbn=value=>{
  if(!/^\d{11}$/.test(value)) return false;
  const weights=[10,1,3,5,7,9,11,13,15,17,19];
  return [...value].reduce((sum,digit,index)=>sum+(Number(digit)-(index===0?1:0))*weights[index],0)%89===0;
};
export function taxSettings(body,text) {
  const au={enabled:body.auEnabled===true,name:text(body.auName),address:text(body.auAddress,220),id:text(body.abn,20).replace(/\s/g,'')};
  const india={enabled:body.inEnabled===true,name:text(body.inName),address:text(body.inAddress,220),id:text(body.gstin,20).toUpperCase()};
  if(au.enabled&&(!au.name||!au.address||!isAbn(au.id))) throw new Error('Enter the registered Australian supplier name, address and valid ABN.');
  if(india.enabled&&(!india.name||!india.address||!isGstin(india.id))) throw new Error('Enter the registered Indian supplier name, address and valid GSTIN.');
  return {au,india};
}
export function taxSnapshot(item,amount,currency,billing,settings) {
  const blank={subtotal:amount,lines:[],total:amount};
  if(billing.market==='AU'&&item.gstAU&&settings.au?.enabled){
    if(currency!=='AUD')throw new Error('Choose AUD for this Australian GST checkout.');
    const gst=Math.round(amount/11);
    if(!gst)throw new Error('This price is too low for the configured GST.');
    return {...blank,subtotal:amount-gst,lines:[{label:'GST (10%)',amount:gst}],seller:settings.au,taxInvoice:true};
  }
  if(billing.market==='IN'&&item.gstIN&&settings.india?.enabled){
    if(currency!=='INR')throw new Error('Choose INR for this India GST checkout.');
    if(!stateName(billing.state)||!billing.address)throw new Error('Enter your India billing address and state or union territory.');
    if(billing.taxId&&(!isGstin(billing.taxId)||billing.taxId.slice(0,2)!==billing.state))throw new Error('Use a GSTIN matching the selected billing state or territory.');
    if(!/^\d{4,8}$/.test(item.sac||''))throw new Error('This service needs a tax classification before it can be ordered.');
    const gst=Math.round(amount*item.gstIN/(10000+item.gstIN));
    if(!gst)throw new Error('This price is too low for the configured GST.');
    const interstate=settings.india.id.slice(0,2)!==billing.state;
    const lower=Math.floor(gst/2);
    const regional=['04','26','31','35','38'].includes(billing.state)?'UTGST':'SGST';
    const lines=interstate?[{label:'IGST ('+item.gstIN/100+'%)',amount:gst}]:[
      {label:'CGST ('+item.gstIN/200+'%)',amount:lower},
      {label:regional+' ('+item.gstIN/200+'%)',amount:gst-lower}
    ];
    return {...blank,subtotal:amount-gst,lines,seller:settings.india,place:stateName(billing.state)+' ('+billing.state+')',sac:item.sac};
  }
  return blank;
}
