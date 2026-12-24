import {AccountMenu,useAccount} from './Account'
import AboutPage from './AboutPage'
import Home from './Home'
import {Architecture,PaymentResult} from './Pages'
import {config,loadStore,watchStore,staticPreview} from './store'
import {packages} from './CateringPage'
import Admin from './Admin'
import CateringPage from './CateringPage'
import Tracking from './Tracking'
import Checkout from './Checkout'
import ChatWidget from './ChatWidget'
import {useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {ShoppingBag, ArrowDownRight, Plus, Minus, X, ArrowUp, Menu} from 'lucide-react'
import '@fontsource/anton/latin-400.css'
import '@fontsource-variable/dm-sans'
import './style.css'

import MenuPage,{items,line,money} from './MenuPage'
const payment=new URLSearchParams(location.search).get('payment')
const architecture=location.pathname==='/architecture'
const isTrack=location.pathname.replace(/\/$/,'')==='/track'
const isCheckout=location.pathname.replace(/\/$/,'')==='/checkout'
const isMenu=location.pathname.replace(/\/$/,'')==='/menu'

const links = <><a href="/">Home</a><a href="/menu">Our menu</a><a href="/catering">Catering</a><a href="/track">Track order</a><a href="/about">About & contact</a></>
const logo = <a href="/" className="brand"><img src="/clutch-kitchen.png" width="668" height="166" alt="Clutch Kitchen"/></a>

function App(){
  const [user,setUser]=useAccount()

  const [open,setOpen]=useState(false)
  const bag=useRef(null)
  function readCart(){
    try {
      const saved=JSON.parse(sessionStorage.getItem('ck-bag'))||{}
      return Object.fromEntries(Object.entries(saved).filter(([key,n])=>{
        const [id,c=0,...extras]=key.split(':')
        const p=items[id]
        return p&&p.available!==false&&p.choices[c]&&extras.every(x=>Object.hasOwn(p.extras,x))&&Number.isInteger(n)&&n>0
      }))
    } catch {return {}}
  }
  const [cart,setCart]=useState(readCart)
  const [,render]=useState(0)
  useEffect(()=>{
    if(architecture)return
    return watchStore(async()=>{
      if(!await loadStore(items,packages))return
      const next=readCart()
      if(config.online)sessionStorage.setItem('ck-bag',JSON.stringify(next))
      setCart(next)
      render(v=>v+1)
    })
  },[])
  const count=Object.values(cart).reduce((a,b)=>a+b,0)
  const total=Object.entries(cart).reduce((sum,[key,n])=>sum+line(key).price*n,0)
  function change(i,n){
    if(line(i).available===false && n>0)return
    const next={...cart,[i]:Math.max(0,(cart[i]||0)+n)}
    if(!next[i]) delete next[i]
    setCart(next)
    try {sessionStorage.setItem('ck-bag',JSON.stringify(next))} catch {}
  }
  function controls(i){
    const name=line(i).name
    return <div className="flex items-center gap-3">
      {cart[i]>0 && <><button aria-label={'Remove '+name} onClick={()=>change(i,-1)}><Minus/></button>{cart[i]}</>}
      <button aria-label={'Add '+name} onClick={()=>change(i,1)}><Plus/></button>
    </div>
  }
  return <>
    <header><nav>
      {logo}
      <div className={'links '+(open?'expanded':'')} onClick={()=>setOpen(false)}>{links}</div>
      <button className="toggle" aria-label="Navigation" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
      <AccountMenu user={user} setUser={setUser}/>
      <button onClick={()=>bag.current.showModal()}><ShoppingBag size={19}/> Bag ({count})</button>
    </nav></header>
    {!config.online&&!architecture&&<div className="sync-note" role="status">{staticPreview?'Static design preview on GitHub Pages — live ordering, accounts and database sync require the backend API.':'Store updates unavailable. Retrying automatically.'}</div>}
    {/^\/about\/?$/.test(location.pathname)?<AboutPage/>:architecture?<Architecture/>:isTrack&&payment?<PaymentResult reference={payment}/>: /^\/catering\/?$/.test(location.pathname)?<CateringPage/>:isTrack?<Tracking/>:isCheckout?<Checkout user={user} cart={cart} total={total} edit={()=>bag.current.showModal()}/>:isMenu?<MenuPage add={change} showBag={()=>bag.current.showModal()}/>:<Home controls={controls}/> }
    <footer>
      <div className="foot">
        <div>{logo}<p>Risky Burger, Shawarma, Noodles and chilled Zobo for one or a crowd.</p></div>
        <div><b>EXPLORE</b>{links}</div>
        <div><b>QUICK LINKS</b><button onClick={()=>bag.current.showModal()}>View bag ({count})</button><a href="/catering">Plan an event</a><a href="#privacy">Privacy</a></div>
      </div>
      <details id="privacy"><summary>How we use your information</summary><p>We use your contact details, order and delivery information to fulfil orders and respond to enquiries. Your bag is stored in this browser tab. Demo items and status are stored in this browser for up to 24 hours, without your contact details. Test checkout sends your email and payment amount to Paystack. Please use sample data during testing.</p></details>
      <div className="base">© {new Date().getFullYear()} Clutch Kitchen<a href="#top">Back to top <ArrowUp size={16}/></a></div>
    </footer>
    {!architecture&&<ChatWidget items={items} packages={packages} cartCount={count} add={change}/>}
    <dialog className="cart-drawer" ref={bag} aria-label="Your bag">
      <div className="cart-heading"><h2>Your <em>bag</em></h2>
        <button aria-label="Close" onClick={()=>bag.current.close()}><X/></button></div>
      <div className="cart-lines">
      {!count && <p>Your bag is empty.</p>}
      {Object.keys(cart).map(i=> <article key={i}>
        <img src={line(i).image} alt=""/>
        <div className="bag-info">{line(i).name}<small>{line(i).details}</small></div>
        <b>{money(line(i).price*cart[i])}</b>
        {controls(i)}
        <button className="delete-line" aria-label={'Remove all '+line(i).name} onClick={()=>change(i,-cart[i])}>Remove</button>
      </article>)}
      </div>
      <div className="bag-actions">
      {count>0&&<><p aria-live="polite">Subtotal <b>{money(total)}</b></p><small>Delivery is calculated at checkout. Pickup is free.</small></>}
      {count>0&&(isCheckout?<button className="cta" onClick={()=>bag.current.close()}>Continue checkout</button>:<a className="cta" href="/checkout">Checkout <ArrowDownRight/></a>)}
      {isMenu?<button className="continue" onClick={()=>bag.current.close()}>Continue shopping</button>:<a href="/menu">Browse menu</a>}
      </div>
    </dialog>
  </>
}
const root=createRoot(document.getElementById('root'))
async function start(){
  const splash=document.getElementById('welcome')
  const intro=splash.classList.contains('intro')
  const elapsed=intro?performance.now()-Number(splash.dataset.start):0
  if(!architecture && !location.pathname.startsWith('/admin')){
    await Promise.all([
      loadStore(items,packages,intro?Math.max(500,Math.ceil(3500-elapsed)):undefined),
      intro&&new Promise(resolve=>setTimeout(resolve,Math.max(0,2700-elapsed)))
    ])
  }
  root.render(location.pathname.replace(/\/$/,'')==='/admin'?<Admin/>:<App/>)
  requestAnimationFrame(()=>{
    if(!intro)return splash.remove()
    splash.classList.add('leaving')
    setTimeout(()=>splash.remove(),310)
  })
}
start()
