import {PolicyNotice} from './Policies'
import {AddressBook} from './Saved'
import ThemeSwitch from './ThemeSwitch'
import {useEffect,useRef,useState} from 'react'
import {Heart,History,UserRound,ArrowRight,X,LayoutDashboard,Eye,EyeOff,ShoppingBag,PackageSearch,Utensils,LogOut,Check} from 'lucide-react'
import {api} from './store'
import './account.css'

const changes=typeof BroadcastChannel==='function'?new BroadcastChannel('ck-account'):null
export function accountRequest(path,data){
  return api(path,{credentials:'include',signal:AbortSignal.timeout(path==='account/session'?85000:path.startsWith('admin/')?45000:10000),method:data?'POST':'GET',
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
  const [forgot,setForgot]=useState(false)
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
  if(forgot)return <Recovery back={()=>setForgot(false)}/>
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
    {register&&<PolicyNotice/>}
    {!register&&<button className="auth-switch forgot" disabled={busy} type="button" onClick={()=>setForgot(true)}>Forgot password?</button>}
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
        {user.role==='customer'&&<>
          <a className="member-link" href="/menu#favourites" onClick={()=>dialog.current.close()}><Heart size={19}/>My favourites<ArrowRight size={17}/></a>
          <AddressBook key={user.accountId}/>
        </>}
        {user.role==='admin'&&<a href="/admin" className="cta"><LayoutDashboard size={18}/>Administrators Dashboard</a>}
        {[[ShoppingBag,'Browse the menu','/menu'],[PackageSearch,'Track an order','/track'],[Utensils,'Plan an event','/catering#quote']].map(([Icon,title,href])=><a className="member-link" href={href} key={href}><Icon size={19}/>{title}<ArrowRight size={17}/></a>)}
        {error&&<div role="alert">{error}</div>}
        <button className="auth-switch" onClick={()=>signOut().catch(()=>setError('Could not sign out. Please retry.'))}><LogOut size={16}/> Sign out</button>
      </div>:<AccountForm key={session} onLogin={setUser}/>}
    </dialog>
  </>
}

const resetPath=/^\/reset-password\/?$/.test(location.pathname)
let resetToken=resetPath?location.hash.slice(1):''
if(resetPath&&location.hash)history.replaceState(null,'',location.pathname)

export function ResetPage(){
  const [login,setLogin]=useState(false)
  return <main className="reset-stage"><ThemeSwitch/>
    <section className="reset-card">
      <a href="/" className="member-art" aria-label="Clutch Kitchen home"><img src="/clutch-kitchen.png" alt="Clutch Kitchen"/></a>
      {login?<AccountForm onLogin={user=>location.replace(user.role==='admin'?'/admin':'/')}/>:
        <Recovery reset back={()=>setLogin(true)}/>}
    </section>
  </main>
}

function Recovery({reset=false,back}){
  const [step,go]=useState(!reset?'request':/^[ac][a-f0-9]{64}$/.test(resetToken)?'choose':'expired')
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  const [show,toggle]=useState(false)
  const min=resetToken.startsWith('a')?15:8
  const choosing=step==='choose'
  const [title,accent,detail]={
    request:['Forgot','password?','Enter your sign-in email to request a private reset link.'],
    sent:['Check your','inbox','If that email matches an account, look for a link from Clutch Kitchen. It expires in 20 minutes. Check spam, then wait two minutes before trying again.'],
    choose:['New','password','Use at least '+min+' characters. Choose something unique to Clutch Kitchen.'],
    expired:['Link','unavailable','This link is missing, expired or already used. Request a fresh one to continue.'],
    done:['Password','updated','Your previous sessions have ended. Sign in with your new password.']
  }[step]
  async function submit(e){
    e.preventDefault()
    if(busy)return
    const data=Object.fromEntries(new FormData(e.currentTarget))
    if(choosing){
      if(!data.password.trim()||Array.from(data.password).length<min)return warn('Use at least '+min+' characters.')
      if(new TextEncoder().encode(data.password).length>72)return warn('Please shorten your password to 72 bytes or fewer.')
      if(data.password!==data.confirm)return warn('The passwords don’t match.')
      data.token=resetToken
    }
    warn('')
    wait(true)
    try{
      await accountRequest(choosing?'account/reset':'account/forgot',data)
      if(choosing){resetToken='';changes?.postMessage('changed')}
      go(choosing?'done':'sent')
    }catch(err){
      if(err.message==='410')go('expired')
      else warn(({'503':'Email recovery is temporarily unavailable. Please try again later.','429':'Too many attempts. Try again in 15 minutes.','400':'Please check your details.'})[err.message]||'Connection interrupted. Please try again.')
    }finally{wait(false)}
  }
  return <form key={step} className="ck-auth recovery" onSubmit={submit}>
    <small>ACCOUNT RECOVERY</small>
    <div role="status"><h2>{title} <em>{accent}</em></h2><p className="auth-intro">{detail}</p></div>
    {step==='request'&&<label>Email<input autoFocus required type="email" name="email" autoComplete="username" maxLength={254} placeholder="you@example.com"/></label>}
    {choosing&&<>
      <div className="pass-field"><label>New password<input required type={show?'text':'password'} name="password" autoComplete="new-password"/></label>
        <button type="button" aria-label={show?'Hide passwords':'Show passwords'} onClick={()=>toggle(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
      <label>Confirm password<input required type={show?'text':'password'} name="confirm" autoComplete="new-password"/></label>
    </>}
    {error&&<div role="alert">{error}</div>}
    {(choosing||step==='request')&&<button disabled={busy} className="cta">{busy?'Please wait…':choosing?'Reset password':'Send reset link'} <ArrowRight size={18}/></button>}
    {['sent','expired'].includes(step)&&<button type="button" className="cta" onClick={()=>go('request')}>Request another link</button>}
    <button type="button" className={step==='done'?'cta':'auth-switch'} disabled={busy} onClick={back}>{step==='done'?'Sign in':'Back to sign in'}</button>
  </form>
}
