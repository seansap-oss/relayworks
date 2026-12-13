import { notFound } from 'next/navigation';
import { report } from '../../../lib/growth.mjs';
import '../../blog/blog.css';

export const metadata={title:'Client report | RelayWorks',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';

export default async function Dashboard({params,searchParams}){
  const data=await report((await params).id,(await searchParams).key);
  if(!data)notFound();
  const months=[...new Set(data.entries.map(entry=>entry.at.slice(0,7)))];
  return <main className="guides">
    <a className="brand" href="/">RelayWorks</a>
    <h1>{data.brand}</h1>
    <p>{data.question}</p>
    <p className="quiet">Each check samples one API response. A mention counts when the brand name appears in the answer. Results can vary between runs and consumer apps.</p>
    {!months.length&&<p>Waiting for the first visibility check.</p>}
    {data.placements.length>0&&<section>
      <h2>Reported placements</h2>
      {data.placements.map(({source})=><p key={source}><a href={source} rel="noreferrer nofollow" target="_blank">{source}</a></p>)}
    </section>}
    {months.map(month=>{
      const rows=data.entries.filter(entry=>entry.at.startsWith(month));
      return <section key={month}>
        <h2>{new Date(month+'-01').toLocaleDateString('en',{month:'long',year:'numeric',timeZone:'UTC'})}</h2>
        {[data.brand,...data.competitors].map(name=><div className="order" key={name}>
          <strong>{name}</strong><span>{rows.filter(row=>row.mentions.includes(name)).length} of {rows.length} answers</span>
        </div>)}
        {rows.map(row=><details key={row.at+row.provider}>
          <summary>{row.at.slice(0,10)} · {row.provider} · {row.model}</summary>
          <p style={{whiteSpace:'pre-wrap'}}>{row.text}</p>
          {!!row.links.length&&<><strong>Links in this answer</strong>
            <ul>{row.links.map(url=><li key={url}><a href={url} rel="noreferrer nofollow" target="_blank">{url}</a></li>)}</ul>
          </>}
        </details>)}
      </section>;
    })}
    {data.subscription&&<nav><a href={data.subscription} rel="noreferrer">Review subscription terms and pricing on Stripe ↗</a></nav>}
  </main>;
}
