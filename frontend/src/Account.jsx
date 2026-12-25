import {useEffect,useRef,useState} from 'react'
import {UserRound,ArrowRight,X,LayoutDashboard} from 'lucide-react'
import {api} from './store'
import './account.css'

const changes=typeof BroadcastChannel==='function'?new BroadcastChannel('ck-account'):null
export function accountRequest(path,data){
  return api(path,{credentials:'include',signal:AbortSignal.timeout(path==='admin/upload'?45000:10000),method:data?'POST':'GET',
    headers:data?{'Content-Type':'application/json','X-Clutch':'storefront'}:{},
    body:data?JSON.stringify(data):undefined})
}
export async function signOut(){
  await accountRequest('account/logout',{})
  changes?.postMessage('changed')
  location.replace('/')
}
export function useAccount(){
  const [user,setUser]=useState(undefined)
  useEffect(()=>{
    let active=true
    async function refresh(){
      try{
        const data=await accountRequest('account/session')
        if(active)setUser(data.user)
      }catch{if(active)setUser(null)}
    }
    refresh()
    const timer=setInterval(refresh,60000)
    window.addEventListener('focus',refresh)
    window.addEventListener('pageshow',refresh)
    changes?.addEventListener('message',refresh)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('pageshow',refresh);changes?.removeEventListener('message',refresh)}
  },[])
  return [user,setUser]
}

export function AccountForm({onLogin}){
  const [register,setRegister]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function submit(e){
    e.preventDefault()
    const data=Object.fromEntries(new FormData(e.currentTarget))
    if(new TextEncoder().encode(data.password).length>72)return setError('Use a password of up to 72 bytes.')
    setBusy(true)
    try{
      const result=await accountRequest(register?'account/register':'account/login',data)
      changes?.postMessage('changed')
      onLogin(result.user)
    }catch(err){
      setError(({'401':'Email or password incorrect.','409':'This email is unavailable. Try signing in.','400':'Check your details and password length.','429':'Too many attempts. Please try again later.'})[err.message]||'Unable to connect. Please try again.')
    }finally{setBusy(false)}
  }
  return <form onSubmit={submit} className="ck-auth">
    <small>CLUTCH KITCHEN</small>
    <h2>{register?<>Create <em>account</em></>:<>Welcome <em>back</em></>}</h2>
    {location.search==='?changed=1'&&<div role="status">Password changed. Please sign in again.</div>}
    {register&&<label>Full name<input required name="name" autoComplete="name" maxLength={90}/></label>}
    <label>Email<input required name="email" type="email" autoComplete="username" maxLength={254}/></label>
    <label>Password<input required name="password" type="password" minLength={register?15:1} autoComplete={register?'new-password':'current-password'}/></label>
    {register&&<small>Use at least 15 characters. Your name and email will be saved for checkout.</small>}
    {error&&<div role="alert">{error}</div>}
    <button className="cta" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <ArrowRight size={18}/></button>
    <button type="button" className="auth-switch" disabled={busy} onClick={()=>{setError('');setRegister(!register)}}>{register?'Already registered? Sign in':'Create account'}</button>
  </form>
}

export function AccountMenu({user,setUser}){
  const dialog=useRef(null)
  const [error,setError]=useState('')
  return <>
    <button className="account-open" aria-label={user?'My account':'Sign in'} onClick={()=>dialog.current.showModal()}>
      <UserRound size={19}/><span>{user?'My account':'Sign in'}</span>
    </button>
    <dialog className="account-dialog" aria-label="Account" ref={dialog}>
      <button className="account-close" aria-label="Close account" onClick={()=>dialog.current.close()}><X size={20}/></button>
      {user?<div className="ck-auth">
        <small>MY ACCOUNT</small><h2>{user.name}</h2><div>{user.email}</div>
        {user.role==='admin'&&<a href="/admin" className="cta"><LayoutDashboard size={18}/>Administrators Dashboard</a>}
        <a href="/menu">Browse menu →</a><a href="/track">Track an order →</a>
        {error&&<div role="alert">{error}</div>}
        <button className="auth-switch" onClick={()=>signOut().catch(()=>setError('Could not sign out. Please retry.'))}>Sign out</button>
      </div>:<AccountForm onLogin={setUser}/>}
    </dialog>
  </>
}
