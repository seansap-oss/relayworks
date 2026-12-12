'use client';
import { useState } from 'react';

export default function ShareLink({href,label}){
  const [feedback,setFeedback]=useState('');
  return <div><button className="link" type="button" onClick={async ()=>{
    const url=new URL(href,window.location.origin).href;
    try {await navigator.clipboard.writeText(url);setFeedback('Link copied.');}
    catch {setFeedback(url);}
  }}>{label}</button>{feedback&&<div className="quiet share-feedback" role="status">{feedback}</div>}</div>;
}
