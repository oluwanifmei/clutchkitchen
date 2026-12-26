import {useEffect,useRef,useState} from 'react'
import {History,UserRound,ArrowRight,X,LayoutDashboard,Eye,EyeOff,ShoppingBag,PackageSearch,Utensils,LogOut,Check} from 'lucide-react'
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
  const [visible,reveal]=useState(false)
  const [length,setLength]=useState(0)
  const [register,setRegister]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function submit(e){
    e.preventDefault()
    const data=Object.fromEntries(new FormData(e.currentTarget))
    if(register&&Array.from(data.password).length<8)return setError('Use at least 8 characters.')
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
    <p className="auth-intro">{register?'Save your name and email for faster checkout.':'Sign in to fill in your details faster at checkout.'}</p>
    {location.search==='?changed=1'&&<div role="status">Password changed. Please sign in again.</div>}
    {register&&<label>Full name<input required name="name" placeholder="Your full name" autoComplete="name" maxLength={90}/></label>}
    <label>Email<input required name="email" type="email" placeholder="you@example.com" autoComplete="username" maxLength={254}/></label>
    <div className="pass-field"><label>Password<input key={String(register)} required name="password" type={visible?'text':'password'} placeholder={register?'Choose a passphrase':'Enter your password'} minLength={register?8:1} autoComplete={register?'new-password':'current-password'} onChange={e=>setLength(Array.from(e.target.value).length)}/></label>
      <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>reveal(v=>!v)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button>
    </div>
    {register&&<small className="pass-hint" aria-live="polite">{length>=8?<><Check size={15}/> Minimum length reached</>:length?(8-length)+' more '+(length===7?'character':'characters')+' needed':'Use at least 8 characters'}</small>}
    {error&&<div role="alert">{error}</div>}
    <button className="cta" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <ArrowRight size={18}/></button>
    <button type="button" className="auth-switch" disabled={busy} onClick={()=>{setError('');reveal(false);setLength(0);setRegister(!register)}}>{register?'Already registered? Sign in':'Create account'}</button>
  </form>
}

export function AccountMenu({user,setUser}){
  const dialog=useRef(null)
  const [session,resetForm]=useState(0)
  const [error,setError]=useState('')
  return <>
    <button className="account-open" aria-label={user?'My account':'Sign in'} onClick={()=>dialog.current.showModal()}>
      <UserRound size={19}/><span>{user?'My account':'Sign in'}</span>
    </button>
    <dialog className="account-dialog" aria-label="Account" ref={dialog} onClose={()=>{resetForm(n=>n+1);setError('')}}>
      <div className="member-art" aria-hidden="true"><img src="/clutch-kitchen.png" alt=""/></div>
      <button className="account-close" aria-label="Close account" onClick={()=>dialog.current.close()}><X size={20}/></button>
      {user?<div className="ck-auth member-home">
        <div className="member-id"><span>{user.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span><div><small>MY ACCOUNT</small><h2>{user.name}</h2><div>{user.email}</div></div></div>
        {user.role==='customer'&&<a href="/orders" className="cta"><History size={18}/>Order history</a>}
        {user.role==='admin'&&<a href="/admin" className="cta"><LayoutDashboard size={18}/>Administrators Dashboard</a>}
        {[[ShoppingBag,'Browse the menu','/menu'],[PackageSearch,'Track an order','/track'],[Utensils,'Plan an event','/catering#quote']].map(([Icon,title,href])=><a className="member-link" href={href} key={href}><Icon size={19}/>{title}<ArrowRight size={17}/></a>)}
        {error&&<div role="alert">{error}</div>}
        <button className="auth-switch" onClick={()=>signOut().catch(()=>setError('Could not sign out. Please retry.'))}><LogOut size={16}/> Sign out</button>
      </div>:<AccountForm key={session} onLogin={setUser}/>}
    </dialog>
  </>
}
