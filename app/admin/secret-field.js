'use client';
import { useEffect, useId, useRef, useState } from 'react';

export default function SecretField({label='Confirm admin password',name='password',placeholder}) {
  const id=useId();
  const input=useRef(null);
  const [visible,setVisible]=useState(false);
  const password=name==='password';
  useEffect(()=>{
    const form=input.current.form;
    const hide=()=>setVisible(false);
    form?.addEventListener('reset',hide);
    form?.addEventListener('submit',hide);
    window.addEventListener('blur',hide);
    return ()=>{
      form?.removeEventListener('reset',hide);
      form?.removeEventListener('submit',hide);
      window.removeEventListener('blur',hide);
    };
  },[]);
  return <div className="secret-field">
    <label htmlFor={id}>{label}</label>
    <div className="secret-entry">
      <input id={id} ref={input} name={name} required={password} placeholder={placeholder}
        type={visible?'text':'password'} autoComplete={password?'current-password':'off'}
        spellCheck={false} autoCapitalize="none" autoCorrect="off"/>
      <button type="button" aria-controls={id} aria-label={(visible?'Hide ':'Show ')+(password?'admin password':label)}
        onClick={()=>setVisible(value=>!value)}>{visible?'Hide':'Show'}</button>
    </div>
  </div>;
}
