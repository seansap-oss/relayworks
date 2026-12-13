import { cache } from 'react';
import { all, get, run, storageAvailable } from './db.mjs';

const starterGuides=[
  {
    slug:'rw-cloud-hosting-setup',packageId:'hosting',keyword:'cloud hosting setup',
    title:'What does cloud hosting setup include?',
    description:'Compare a single website deployment with a managed launch and separate the setup fee from recurring hosting costs.',
    body:`Cloud hosting setup connects your website to a running server, gives it a public address and enables HTTPS. The right package depends on how often you deploy changes and what would happen if the site went offline.

## When is a basic setup enough?

For a small business site with opening hours, service pages and a contact form, start with one production deployment. Check that the form delivers to the right inbox and that both the main domain and www address reach the same site.

## When should you add staging and monitoring?

If your team changes a booking flow or checkout every week, ask for a staging site. Use it to test a release before customers see it. Agree on who gets outage alerts and who can restore the latest backup. Compare the Managed Cloud Launch package if these are priorities.

## How should you compare quotes?

Separate the one-time setup fee from the recurring bill for compute, storage, backups and traffic. Ask for an estimate for a normal month and a busy month. Record who owns the hosting account and who will handle renewals.`
  },
  {
    slug:'rw-domain-transfer-dns',packageId:'domain-medium',keyword:'domain transfer and DNS setup',
    title:'Do you need a domain transfer to move your website?',
    description:'Learn when a DNS update is enough, when to transfer registration and how to keep email working through a website move.',
    body:`You can usually move a website by changing DNS records while keeping the same registrar. A domain transfer changes who manages the registration and renewal. It does not move the website files or mailboxes.

## What should you check before changing DNS?

Identify the registrar, the DNS host, the web host and the email provider. These may be four separate companies. Save the current DNS records and identify which ones serve the website, email and any subdomains.

## How do you keep business email working?

For a website-only move, check which records the new host actually needs. Preserve the mail routing records and the TXT records used for email authentication. If you change nameservers, prepare the complete DNS zone at the new provider first.

## What should you test after the move?

Open the main domain and www address over HTTPS. Test redirects and contact forms, then send a message both to and from your business mailbox. Keep the previous hosting available until these checks pass.`
  },
  {
    slug:'rw-backend-for-small-business',packageId:'backend',keyword:'backend setup for a website',
    title:'Does your business website need a backend?',
    description:'Decide when a website needs a database, customer accounts and an API, with a practical example for a booking service.',
    body:`A brochure site can often use static pages and a hosted contact form. A website that saves bookings, keeps order history or shows private information to customers needs a backend service to manage that data.

## Start with a single customer journey

Consider an appointment request. A simple enquiry can arrive by email. If customers can reserve a slot instantly, the system must also check availability and prevent two customers from taking the same slot.

## Which features belong in the setup?

List the information you need to store and who should be able to read or change it. A customer might see their own bookings, while a receptionist needs the full calendar. Include sign-in, database permissions and connections to existing tools in the scope.

## What does a working handover look like?

Ask for a demonstration with two separate test accounts. Check that each customer sees only their own records, that a cancelled appointment frees the slot and that your team can recover access. Agree on ongoing hosting and support costs separately.`
  }
].map(guide=>({...guide,revision:0,published:true}));

export const guides=cache(async ()=>{
  const records=new Map(starterGuides.map(guide=>[guide.slug,guide]));
  if(storageAvailable()){
    for(const row of await all('SELECT * FROM guides ORDER BY rowid DESC')){
      records.set(row.slug,{...JSON.parse(row.data),revision:row.revision});
    }
  }
  return [...records.values()].map(guide=>guide.publishAt&&Date.parse(guide.publishAt)<=Date.now()
    ?{...guide,published:true,publishAt:null}:guide);
});

export async function publishedGuides(){
  return (await guides()).filter(guide=>guide.published);
}

export async function saveGuide(input){
  const {slug,revision,packageId,published}=input;
  if(!/^rw-[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)||typeof slug!=='string'||slug.length>100||
    !Number.isSafeInteger(revision)||revision<0||typeof published!=='boolean'||typeof packageId!=='string')return false;
  const guide={slug,packageId,published};
  if(!published&&input.publishAt){
    const time=Date.parse(input.publishAt);
    if(!Number.isFinite(time)||time<=Date.now())return false;
    guide.publishAt=new Date(time).toISOString();
  }
  for(const [key,max] of Object.entries({title:150,keyword:120,description:300,body:15000})){
    const value=input[key];
    if(typeof value!=='string'||!value.trim()||value.length>max)return false;
    guide[key]=value.trim();
  }
  const item=await get('SELECT data FROM packages WHERE id=?',packageId);
  if((published||guide.publishAt)&&(!item||!JSON.parse(item.data).active))return false;
  const data=JSON.stringify(guide);
  const changed=revision===0
    ?await run('INSERT OR IGNORE INTO guides VALUES (?,1,?)',slug,data)
    :await run('UPDATE guides SET data=?,revision=revision+1 WHERE slug=? AND revision=?',data,slug,revision);
  return changed===1?'saved':'conflict';
}

export async function guideSales(){
  return all(`SELECT json_extract(data,'$.guide') AS slug,json_extract(data,'$.currency') AS currency,
    COUNT(*) AS orders, SUM(CASE WHEN status='paid' THEN 1 ELSE 0 END) AS paid,
    SUM(CASE WHEN status='paid' THEN json_extract(data,'$.amount') ELSE 0 END) AS revenue
    FROM orders WHERE json_extract(data,'$.guide') IS NOT NULL GROUP BY slug,currency`);
}
