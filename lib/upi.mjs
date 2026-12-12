import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

export const validUpiId=id=>/^[a-z0-9._+-]{2,120}@[a-z0-9-]{2,35}$/i.test(id);
function scan(buffer) {
  if(buffer.length<33||buffer.toString('hex',0,8)!=='89504e470d0a1a0a'||
    buffer.toString('ascii',12,16)!=='IHDR'||buffer.readUInt32BE(16)>800||buffer.readUInt32BE(20)>800) {
    throw new Error('Use a PNG no larger than 800 × 800 pixels.');
  }
  let parsed;
  try {parsed=PNG.sync.read(buffer);}
  catch {throw new Error('The PNG could not be read.');}
  const pixels=new Uint8ClampedArray(parsed.data);
  // Composite transparent PNGs onto white before scanning.
  for(let i=0;i<pixels.length;i+=4) {
    const opacity=pixels[i+3]/255;
    for(let channel=0;channel<3;channel++)pixels[i+channel]=255+(pixels[i+channel]-255)*opacity;
    pixels[i+3]=255;
  }
  return jsQR(pixels,parsed.width,parsed.height,{inversionAttempts:'attemptBoth'})?.data;
}
export function verifyUploadedQr(value,id) {
  if(typeof value!=='string'||value.length>140000||!/^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(value)) {
    throw new Error('Upload a PNG under 100 KB.');
  }
  const decoded=scan(Buffer.from(value.slice('data:image/png;base64,'.length),'base64'));
  let url;
  try {url=new URL(decoded);}
  catch {throw new Error('The image must contain a readable merchant UPI payment QR.');}
  const pa=url.searchParams.getAll('pa');
  if(url.protocol!=='upi:'||url.hostname!=='pay'||pa.length!==1||pa[0].toLowerCase()!==id.toLowerCase()||
    (url.searchParams.has('cu')&&url.searchParams.get('cu')!=='INR')) {
    throw new Error('The uploaded QR does not match the configured UPI ID and INR.');
  }
}
export function upiIntent(order,data) {
  const params=new URLSearchParams({pa:data.upi.id,pn:data.upi.name,tr:order.id,am:(data.amount/100).toFixed(2),cu:'INR',tn:'RelayWorks '+order.id});
  return 'upi://pay?'+params;
}
export async function orderQr(order,data) {
  const payload=upiIntent(order,data);
  const buffer=await QRCode.toBuffer(payload,{width:320,margin:4,errorCorrectionLevel:'M'});
  if(scan(buffer)!==payload)throw new Error('The generated UPI QR could not be verified.');
  return buffer;
}
