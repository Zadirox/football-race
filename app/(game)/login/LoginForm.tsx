'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { signInAction, type AuthResult } from '@/lib/auth/actions';
import styles from './login.module.css';

/** Password stays in the autofillable browser field and is submitted directly to the existing action. */
export function LoginForm({ configured }: { configured: boolean }) {
  const [state, formAction, pending] = useActionState<AuthResult | null, FormData>(signInAction, null);
  const [showPassword,setShowPassword]=useState(false);
  const error=useRef<HTMLParagraphElement>(null);

  useEffect(()=>{
    function closeOnEscape(e:KeyboardEvent){
      if(e.key!=='Escape'||e.defaultPrevented||pending||document.querySelector('dialog[open],[aria-modal="true"]'))return;
      document.querySelector<HTMLButtonElement>('[data-season-login] .panel__close')?.click();
    }
    window.addEventListener('keydown',closeOnEscape);
    return()=>window.removeEventListener('keydown',closeOnEscape);
  },[pending]);
  useEffect(()=>{if(state&&!state.ok)error.current?.focus();},[state]);
  useEffect(()=>{if(pending)setShowPassword(false);},[pending]);

  return (
    <form className={styles.form} action={formAction} noValidate aria-busy={pending}>
      <div className={styles.field}>
        <label htmlFor="login">Ник или почта</label>
        <input id="login" name="login" type="text" autoComplete="username" required
          autoCapitalize="none" spellCheck={false} placeholder="Ник или почта"/>
      </div>
      <div className={styles.field}>
        <label htmlFor="password">Пароль</label>
        <div className={styles.passwordBox}>
          <input id="password" name="password" type={showPassword?'text':'password'} autoComplete="current-password"
            required minLength={8} placeholder="••••••••"/>
          <button type="button" className={styles.visibility} aria-controls="password" aria-pressed={showPassword}
            aria-label={showPassword?'Скрыть пароль':'Показать пароль'} onClick={()=>setShowPassword(v=>!v)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M2.5 12s3.3-5.8 9.5-5.8 9.5 5.8 9.5 5.8-3.3 5.8-9.5 5.8S2.5 12 2.5 12Z" stroke="currentColor" strokeWidth="1.55"/>
              <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.55"/>
              {showPassword&&<path d="M4.6 20 19.4 4" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round"/>}
            </svg>
          </button>
        </div>
      </div>
      {state&&!state.ok&&<p ref={error} className={styles.error} role="alert" tabIndex={-1}>{state.message}</p>}
      <button type="submit" className={styles.submit} disabled={pending||!configured}>
        {pending?'Проверяем…':configured?'Войти':'Вход отключён'}
      </button>
      {!configured&&<p className={styles.hint}>В демо можно играть без входа.</p>}
    </form>
  );
}
