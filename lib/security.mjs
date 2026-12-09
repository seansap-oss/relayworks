import { createHmac, timingSafeEqual, createHash, randomBytes } from 'node:crypto';
export const hash = value => createHash('sha256').update(String(value)).digest('hex');
export const sign = (secret,value) => createHmac('sha256',secret).update(value).digest('hex');
export const same = (a,b) => timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
export const token = () => randomBytes(32).toString('base64url');
export const demo = () => process.env.DEMO_MODE === '1';
export function origin() {
  const value=process.env.APP_URL || 'http://127.0.0.1:3000';
  const url=new URL(value);
  if (url.protocol !== 'https:' && !['127.0.0.1','localhost'].includes(url.hostname)) {
    throw new Error('Set APP_URL to the public HTTPS origin.');
  }
  return url.origin;
}
export const hasAdmin = () => (process.env.ADMIN_PASSWORD?.length??0)>=16 && (process.env.ADMIN_SESSION_SECRET?.length??0)>=32;
export const quoteToken = (id, version) => Buffer.from(
  sign(process.env.ADMIN_SESSION_SECRET,'relayworks/quote/'+id+'/'+version),'hex'
).toString('base64url');
export const validPassword = password => hasAdmin() && typeof password==='string' && same(password,process.env.ADMIN_PASSWORD);
export function session() {
  const value=(Math.floor(Date.now()/1000)+8*60*60)+'.'+token();
  return value+'.'+sign(process.env.ADMIN_SESSION_SECRET,value);
}
export function admin(req) {
  const parts=req.cookies.get('rw_admin')?.value.split('.');
  return hasAdmin() && parts?.length === 3 && Number(parts[0])>Date.now()/1000 &&
    same(parts[2],sign(process.env.ADMIN_SESSION_SECRET,parts.slice(0,2).join('.')));
}
