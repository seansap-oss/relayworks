'use client';
import { useState } from 'react';

const labels={draft:'Draft',sending:'Check delivery',contacted:'Contacted',replied:'Replied',placed:'Placed',closed:'Closed'};

function Editor({draft,project,guides,site,submit,busy,cancel}){
  const [source,setSource]=useState(draft.source||'');
  const [subject,setSubject]=useState(draft.subject||'');
  const [text,setText]=useState(draft.text||'');
  const [slug,setSlug]=useState('');
  function prepare(){
    const guide=guides.find(item=>item.slug===slug);
    const resource=guide?site+'/blog/'+guide.slug:site;
    const summary=guide?guide.description:'RelayWorks helps small businesses choose and set up hosting, domains and software.';
    setSubject(guide?'Resource suggestion for your readers':'A resource for your readers');
    setText([
      'Hello,',
      'I’m writing about your page '+source.trim()+'.',
      'Readers asking “'+project.question+'” may find this resource useful. '+summary,
      resource,
      'If it fits your editorial guidelines, would you consider including it on that page?',
      'Thank you,\nRelayWorks'
    ].join('\n\n'));
  }
  return <form className="form" onSubmit={event=>{
    event.preventDefault();
    submit('pitch',{draftId:draft.id,revision:draft.revision,...Object.fromEntries(new FormData(event.currentTarget))},'Draft saved.');
  }}>
    <label>Publisher page<input name="source" type="url" required readOnly={!!draft.id} maxLength={1500} value={source} onChange={event=>setSource(event.target.value)}/></label>
    <label>Editor’s email (optional until sending)<input name="recipient" type="email" maxLength={254} defaultValue={draft.recipient}/></label>
    <label>Resource to suggest<select value={slug} onChange={event=>setSlug(event.target.value)}>
      <option value="">RelayWorks homepage</option>
      {guides.map(item=><option key={item.slug} value={item.slug}>{item.title}</option>)}
    </select></label>
    <button type="button" className="btn outline" onClick={prepare} disabled={!source.trim()}>{text?'Replace text with suggested pitch':'Prepare a pitch'}</button>
    <label>Subject<input name="subject" required value={subject} onChange={event=>setSubject(event.target.value)} maxLength={160}/></label>
    <label>Message<textarea name="text" required value={text} onChange={event=>setText(event.target.value)} rows={9} maxLength={5000}/></label>
    <div className="order-actions">
      <button className="btn primary" disabled={busy}>Save draft</button>
      <button type="button" className="btn outline" onClick={cancel} disabled={busy}>Cancel</button>
    </div>
  </form>;
}

function SavedPitch({draft,edit,submit,emailEnabled,busy}){
  const {id,revision,source,status,recipient}=draft;
  const identifiers={draftId:id,revision};
  const followUp=status==='contacted'&&Date.now()-Date.parse(draft.updated)>=7*86400000;
  function track(next,label){
    return <button className="btn outline" disabled={busy} onClick={()=>submit('track',{...identifiers,status:next},'Status updated.')}>{label}</button>;
  }
  return <details className="admin-card">
    <summary>{new URL(source).hostname} · {labels[status]}{followUp?' · Follow-up due':''}</summary>
    <div className="stack">
      <a href={source} target="_blank" rel="noreferrer">{source} ↗</a>
      <strong>{draft.subject}</strong>
      <p style={{whiteSpace:'pre-wrap'}}>{draft.text}</p>
      {recipient&&<p>To {recipient}</p>}
      {draft.updated&&<p className="quiet">Updated {new Date(draft.updated).toLocaleDateString()}</p>}
      {status==='sending'&&<p className="notice">Check Resend for this message before retrying or recording its status.</p>}
      {['draft','sending'].includes(status)&&recipient&&emailEnabled&&<form className="form" onSubmit={event=>{
        event.preventDefault();
        submit('dispatch',{...identifiers,confirmRecipient:recipient},'Resend accepted the message.');
      }}>
        <label className="checkbox"><input type="checkbox" required/> I reviewed this message and approve sending it to {recipient}.</label>
        <button className="btn primary" disabled={busy}>{status==='sending'?'Retry saved message':'Send email'}</button>
      </form>}
      {status==='draft'&&!emailEnabled&&<p className="quiet">Configure the receipt sender to send through Resend, or copy this draft into your mail app.</p>}
      <div className="order-actions">
        {status==='draft'&&<button className="btn outline" disabled={busy} onClick={()=>edit(draft)}>Edit draft</button>}
        {['draft','sending'].includes(status)&&track('contacted','Mark contacted')}
        {status==='contacted'&&track('replied','Mark replied')}
        {['contacted','replied'].includes(status)&&track('placed','Show placement in client report')}
        {status!=='closed'&&track('closed','Close')}
        {status==='closed'&&!draft.attempted&&track('draft','Reopen draft')}
      </div>
    </div>
  </details>;
}

export default function Outreach({project,guides,site,api,emailEnabled,discovery}){
  const [board,setBoard]=useState(null);
  const [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function submit(action,fields={},success=''){
    setBusy(true);
    setMessage('');
    try{
      if(action){
        await api('/growth/'+action,{id:project.id,...fields});
        setDraft(null);
      }
      setBoard(await api('/growth/outreach',{id:project.id}));
      setMessage(success);
    }catch(error){
      setMessage(error.message);
      if(action==='dispatch')setBoard(null);
    }finally{setBusy(false);}
  }
  return <details style={{overflowWrap:'anywhere'}} onToggle={event=>{
    if(event.currentTarget.open&&!draft&&!busy)submit();
  }}>
    <summary>Sources &amp; outreach</summary>
    <div className="stack">
      {message&&<p role="status" className="notice">{message}</p>}
      {busy&&<p role="status">Working…</p>}
      {draft?<Editor project={project} draft={draft} guides={guides} site={site} submit={submit} busy={busy} cancel={()=>setDraft(null)}/>:<>
        <div className="order-actions">
          <button className="btn outline" disabled={busy} onClick={()=>submit()}>Refresh sources</button>
          <button className="btn outline" disabled={busy} onClick={()=>setDraft({})}>Add publisher page</button>
          {discovery&&<button className="btn outline" disabled={busy} onClick={()=>submit('discover',{},'Publisher search updated.')}>Find publishers with OpenAI</button>}
        </div>
        {board&&<>
          <p className="quiet">Links in recorded answers appear first. Review each page before contacting its publisher. {discovery&&'Publisher search sends the buyer question to OpenAI and may incur charges.'}</p>
          {board.pages.map(page=><div key={page.url} className="stack">
            <a href={page.url} target="_blank" rel="noreferrer">{page.url} ↗</a>
            <div className="order-actions"><span>{page.count?page.count+' appearances · '+page.providers.join(', '):'Publisher search'}</span>
              <button className="link" disabled={busy} onClick={()=>setDraft({source:page.url})}>Draft pitch</button>
            </div>
          </div>)}
          {!board.pages.length&&<p>No new sources. Record an answer with a link or add a publisher page above.</p>}
          {board.drafts.map(item=><SavedPitch key={item.id+item.revision} draft={item} edit={setDraft} submit={submit} emailEnabled={emailEnabled} busy={busy}/>)}
        </>}
      </>}
    </div>
  </details>;
}
