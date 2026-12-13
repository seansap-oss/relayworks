'use client';
import { useState } from 'react';
import { money } from '../../lib/catalog.mjs';

function draftFor(pack){
  const keyword=pack.name.toLowerCase();
  const scope=pack.scope?.length?pack.scope.map(line=>'- '+line).join('\n'):'Check the deliverables, access requirements and handover process with the team before scheduling the work.';
  return {
    slug:'rw-'+pack.id+'-guide',revision:0,published:false,packageId:pack.id,keyword,
    title:'What does '+pack.name+' include?',
    description:pack.description.slice(0,300),
    body:[pack.description,'## What is included?',scope,'## What should you prepare?',
      'List the systems you already use, who manages them and the date you need the work completed.',
      '## How is the service priced?',pack.term==='quote'
        ?'We review your requirements and agree on the scope and price before starting.'
        :'The package below shows the current service fee. Check third-party subscription and renewal costs separately before ordering.'
    ].join('\n\n')
  };
}

function QueryIdeas({choose}){
  const [source,setSource]=useState('');
  const ideas=source.split(/\r?\n/).map(line=>{
    const [query,clicks,impressions]=line.split('\t');
    return {query:query.trim(),clicks:Number(clicks?.replaceAll(',','')),impressions:Number(impressions?.replaceAll(',',''))};
  }).filter(row=>row.query&&row.impressions>0&&row.clicks>=0&&row.impressions>=row.clicks)
    .sort((a,b)=>(b.impressions-b.clicks)-(a.impressions-a.clicks)).slice(0,10);
  return <details>
    <summary>Find topics from Google Search Console</summary>
    <div className="form">
      <label>Paste spreadsheet rows in query, clicks, impressions order
        <textarea rows={4} value={source} maxLength={100000} onChange={event=>setSource(event.target.value)} placeholder="Copy the first three columns from the Queries tab"/>
      </label>
      {source&&!ideas.length&&<p className="quiet">Use tab-separated columns with numeric clicks and impressions.</p>}
      {!!ideas.length&&<p className="quiet">Largest gaps between impressions and clicks. Choose a phrase for the current guide.</p>}
      {ideas.map((row,index)=><button key={index} type="button" className="package-row" onClick={()=>choose(row.query.slice(0,120))}>
        <strong>{row.query}</strong><span>{row.clicks} clicks · {row.impressions} impressions · {(100*row.clicks/row.impressions).toFixed(1)}% CTR</span>
      </button>)}
    </div>
  </details>;
}

function Editor({initial,packages,save,busy}){
  const [guide,setGuide]=useState(initial);
  const field=name=>({value:guide[name],onChange:event=>setGuide({...guide,[name]:event.target.value}),required:true});
  const headings=guide.body.match(/^## .+/gm)||[];
  const checks=[
    [guide.keyword.trim()&&guide.title.toLowerCase().includes(guide.keyword.trim().toLowerCase()),'Include the target phrase naturally in the title.'],
    [guide.description.length>=60&&guide.description.length<=165,'Write a concise search description (60–165 characters).'],
    [headings.some(line=>line.endsWith('?')),'Add a question heading and answer it directly.'],
    [guide.body.trim().split(/\s+/).length>=120,'Add a practical example or specific handover checks.'],
    [packages.some(pack=>pack.id===guide.packageId&&pack.active),'Link an active service package.']
  ];
  const tips=checks.filter(([ok])=>!ok);
  return <form className="admin-card form" onSubmit={event=>{
    event.preventDefault();
    const published=event.nativeEvent.submitter.value==='publish';
    save('/guide',{...guide,published},published?'Guide published.':'Guide saved privately.');
  }}>
    <h2>{initial.published?'Edit published guide':'Guide editor'}</h2>
    <label>Service package<select {...field('packageId')}>{packages.map(pack=><option key={pack.id} value={pack.id}>{pack.name}{!pack.active?' (hidden)':''}</option>)}</select></label>
    <label>Target search phrase<input {...field('keyword')} maxLength={120}/></label>
    <QueryIdeas choose={keyword=>setGuide({...guide,keyword})}/>
    <label>Title<input {...field('title')} maxLength={150}/></label>
    <label>Guide URL after /blog/<input {...field('slug')} readOnly={initial.saved} pattern="rw-[a-z0-9]+(-[a-z0-9]+)*" title="Start with rw- and use lowercase words separated by hyphens" maxLength={100}/></label>
    <label>Search description<textarea {...field('description')} rows={3} maxLength={300}/></label>
    <label>Guide text · Markdown<textarea {...field('body')} rows={15} maxLength={15000}/></label>
    <p className="quiet">Use ## for headings. Current pricing, the checkout link and related guides appear automatically.</p>
    <strong>Editorial checks · {checks.length-tips.length} of {checks.length}</strong>
    {!!tips.length&&<ul className="package-scope">{tips.map(([,tip])=><li key={tip}>{tip}</li>)}</ul>}
    <div className="order-actions">
      <button className="btn primary" value="publish" disabled={busy}>{initial.published?'Publish changes':'Publish guide'}</button>
      <button className="btn outline" value="draft" disabled={busy}>{initial.published?'Unpublish and save draft':'Save draft'}</button>
    </div>
  </form>;
}

export default function Search({data,save,busy}){
  const [selection,setSelection]=useState(data.guides[0]?.slug);
  const [topic,setTopic]=useState('');
  const selected=data.guides.find(item=>item.slug===selection);
  const pack=data.packages.find(item=>item.id===topic);
  const initial=selected?{...selected,saved:true}:pack&&draftFor(pack);
  if(pack&&data.guides.some(item=>item.slug===initial.slug)){
    initial.slug+='-'+(data.guides.length+1);
  }
  return <div className="admin-grid">
    <section className="admin-card stack">
      <h2>Search &amp; guides</h2>
      <p className="quiet">Choose a service to draft a guide from the package details. Review the wording and add an example before publishing.</p>
      <label className="form">Draft from a service<select value={topic} onChange={event=>{setTopic(event.target.value);setSelection('');}}>
        <option value="">Choose a topic</option>
        {data.packages.filter(item=>item.active).map(item=><option key={item.id} value={item.id}>{item.name}{data.guides.some(g=>g.packageId===item.id)?'':' · No guide yet'}</option>)}
      </select></label>
      <h3>Guide performance</h3>
      <p className="quiet">All-time orders started from guide links. Revenue counts confirmed payments in each currency.</p>
      {data.guides.map(item=>{
        const rows=data.sales.filter(row=>row.slug===item.slug);
        return <div key={item.slug}>
          <button className={'package-row '+(selection===item.slug?'selected':'')} onClick={()=>{setSelection(item.slug);setTopic('');}}>
            <strong>{item.title}</strong><span>{item.published?'Published':'Draft'} · {item.keyword}</span>
            {!rows.length&&<span>0 orders</span>}
            {rows.map(row=><span key={row.currency}>{row.orders} orders · {row.paid} paid · {money(row.revenue,row.currency)}</span>)}
          </button>
          {item.published&&<a className="link" href={'/blog/'+item.slug} target="_blank" rel="noopener">View guide ↗</a>}
        </div>;
      })}
    </section>
    {initial&&<Editor key={initial.slug+'-'+initial.revision} initial={initial} packages={data.packages} busy={busy} save={async (...args)=>{
      const result=await save(...args);
      if(result){setSelection(result.slug);setTopic('');}
    }}/>}
  </div>;
}
