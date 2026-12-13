import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createClient } from '@libsql/client';
import { starter } from './catalog.mjs';

let connection;
export const storageAvailable=()=>Boolean(process.env.TURSO_DATABASE_URL)||process.env.VERCEL!=='1';
const schema=[
  `CREATE TABLE IF NOT EXISTS ai_usage(
    id TEXT PRIMARY KEY, month TEXT NOT NULL, purchase TEXT, cents INTEGER NOT NULL,
    provider TEXT NOT NULL, status TEXT NOT NULL, copy TEXT, created INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS ai_month ON ai_usage(month)',
  'CREATE INDEX IF NOT EXISTS ai_purchase ON ai_usage(purchase)',
  'CREATE TABLE IF NOT EXISTS integrations(name TEXT PRIMARY KEY,revision INTEGER NOT NULL,data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,data TEXT NOT NULL)',
  `CREATE TABLE IF NOT EXISTS outreach(
    id TEXT PRIMARY KEY, project TEXT NOT NULL, source TEXT NOT NULL, revision INTEGER NOT NULL,
    status TEXT NOT NULL, data TEXT NOT NULL, attempted TEXT, provider_id TEXT,
    UNIQUE(project,source)
  )`,
  'CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, version TEXT UNIQUE NOT NULL, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS observations(project TEXT NOT NULL, at TEXT NOT NULL, provider TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(project,at,provider))',
  'CREATE TABLE IF NOT EXISTS guides(slug TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS packages(id TEXT PRIMARY KEY, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY, data TEXT NOT NULL)',
  "INSERT OR IGNORE INTO settings VALUES ('ai','{\"provider\":\"Gemini\",\"monthly\":0}')",
  `CREATE TABLE IF NOT EXISTS orders(
    id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, data TEXT NOT NULL,
    status TEXT NOT NULL, provider_id TEXT UNIQUE, credit TEXT UNIQUE,
    paid_at TEXT, receipt_id TEXT, receipt_attempt TEXT, created_at TEXT NOT NULL
  )`,
  'CREATE TABLE IF NOT EXISTS rate(bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, action TEXT NOT NULL, target TEXT NOT NULL, at TEXT NOT NULL)',
  "INSERT OR IGNORE INTO settings VALUES ('bank','{}'),('upi','{}'),('tax','{}'),('receipt','{}'),('storefront','{}'),('editorial','{}')"
];
async function connect(){
  if(!storageAvailable())throw new Error('Persistent storage is not configured.');
  const configured=process.env.TURSO_DATABASE_URL;
  let adapter;
  if(configured){
    const remote=createClient({url:configured,authToken:process.env.TURSO_AUTH_TOKEN});
    adapter={
      execute:async(sql,args)=>{
        const result=await remote.execute({sql,args});
        return {rows:result.rows,changes:result.rowsAffected};
      },
      batch:statements=>remote.batch(statements,'write')
    };
  }else{
    const file=resolve(process.env.RELAYWORKS_DB||(process.env.DEMO_MODE==='1'?'./data/demo.sqlite':'./data/relayworks.sqlite'));
    mkdirSync(dirname(file),{recursive:true});
    const local=new DatabaseSync(file);
    local.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL');
    adapter={
      execute(sql,args){
        const statement=local.prepare(sql);
        return statement.columns().length?{rows:statement.all(...args)}:statement.run(...args);
      },
      batch(statements){
        local.exec('BEGIN IMMEDIATE');
        try{
          for(const {sql,args=[]} of statements)adapter.execute(sql,args);
          local.exec('COMMIT');
        }catch(error){local.exec('ROLLBACK');throw error;}
      }
    };
  }
  await adapter.batch(schema.map(sql=>({sql})));
  const ready=await adapter.execute("SELECT 1 FROM settings WHERE id='services-v3' AND data='true'",[]);
  if(!ready.rows[0]){
    await adapter.batch([
      ...starter.map(pack=>({sql:'INSERT OR IGNORE INTO packages VALUES (?,?)',args:[pack.id,JSON.stringify(pack)]})),
      {sql:"INSERT INTO settings VALUES ('services-v3','true') ON CONFLICT(id) DO UPDATE SET data='true'"}
    ]);
  }
  return adapter;
}
export function db(){
  connection??=connect().catch(error=>{connection=undefined;throw error;});
  return connection;
}
const execute=async(sql,args)=>(await db()).execute(sql,args);
export const all=async(sql,...args)=>(await execute(sql,args)).rows;
export const get=async(sql,...args)=>(await all(sql,...args))[0];
export const run=async(sql,...args)=>(await execute(sql,args)).changes;
export const packages=async()=>(await all('SELECT data FROM packages ORDER BY rowid')).map(row=>JSON.parse(row.data));
export const setting=async key=>JSON.parse((await get('SELECT data FROM settings WHERE id=?',key)).data);
export const saveSetting=(key,value)=>run('UPDATE settings SET data=? WHERE id=?',JSON.stringify(value),key);
export const bank=()=>setting('bank');
export const orderById=id=>get('SELECT * FROM orders WHERE id=?',id);
export const details=order=>JSON.parse(order.data);
export const audit=(action,target)=>run('INSERT INTO audit(action,target,at) VALUES (?,?,?)',action,target,new Date().toISOString());
export async function limited(bucket,maximum,seconds){
  const now=Math.floor(Date.now()/1000);
  const row=await get(`
    INSERT INTO rate VALUES (?,1,?) ON CONFLICT(bucket)
    DO UPDATE SET
      hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END,
      expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END
    RETURNING hits`,bucket,now+seconds,now,now);
  return row.hits>maximum;
}
