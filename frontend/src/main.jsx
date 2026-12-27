import {useOffer,Discount} from './Offers'
import {KitchenStatus} from './Kitchen'
import {SavedProvider} from './Saved'
import {ResetPage} from './Account'
import OrderHistory from './OrderHistory'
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
import {ShoppingBag, ArrowDownRight, Plus, Minus, X, ArrowUp, Menu, Trash2} from 'lucide-react'
import '@fontsource/anton/latin-400.css'
import '@fontsource-variable/dm-sans'
import './style.css'
import './polish.css'
import './order-flow.css'

import MenuPage,{items,line,cartSummary,money} from './MenuPage'
import ThemeSwitch from './ThemeSwitch'
import './theme.css'
import './navigation.css'
const payment=new URLSearchParams(location.search).get('payment')
const architecture=location.pathname==='/architecture'
const isTrack=location.pathname.replace(/\/$/,'')==='/track'
const isCheckout=location.pathname.replace(/\/$/,'')==='/checkout'
const isMenu=location.pathname.replace(/\/$/,'')==='/menu'

const links = [['/','Home'],['/menu','Our menu'],['/catering','Catering'],['/track','Track order'],['/about','About & contact']].map(([href,title])=>
  <a key={href} href={href} aria-current={(location.pathname.replace(/\/$/,'')||'/')===href?'page':undefined}>{title}</a>)
const logo = <a href="/" className="brand"><img src="/clutch-kitchen.png" width="668" height="166" alt="Clutch Kitchen"/></a>

function App(){
  const [user,setUser]=useAccount()

  const [open,setOpen]=useState(false)
  const navigation=useRef(null)
  useEffect(()=>{
    if(!open)return
    function close(e){
      if(e.key==='Escape'){
        setOpen(false)
        navigation.current?.querySelector('.toggle')?.focus()
      }else if(!navigation.current?.contains(e.target))setOpen(false)
    }
    document.addEventListener('pointerdown',close)
    document.addEventListener('focusin',close)
    document.addEventListener('keydown',close)
    return ()=>{
      document.removeEventListener('pointerdown',close)
      document.removeEventListener('focusin',close)
      document.removeEventListener('keydown',close)
    }
  },[open])
  const [confirmClear,setConfirmClear]=useState(false)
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
  const summary=cartSummary(cart)
  const count=summary.itemCount
  const offer=useOffer(cart,summary.subtotal)
  const total=summary.subtotal-offer.discount
  function addPair(indices){
    const next={...cart}
    for(const i of indices)next[i]=(next[i]||0)+1
    reorder(next)
  }
  const drink=items.findIndex(item=>item?.available&&item.category==='Zobo')
  const suggestDrink=isMenu&&count>0&&drink>=0&&!Object.keys(cart).some(key=>line(key)?.category==='Zobo')
  function change(i,n){
    const info=line(i)
    if(!info)return
    if(info.available===false && n>0)return
    const next={...cart,[i]:Math.max(0,(cart[i]||0)+n)}
    if(!next[i]) delete next[i]
    setCart(next)
    setConfirmClear(false)
    try {sessionStorage.setItem('ck-bag',JSON.stringify(next))} catch {}
  }
  function reorder(next){
    setCart(next)
    sessionStorage.setItem('ck-bag',JSON.stringify(next))
    setConfirmClear(false)
    bag.current.showModal()
  }
  function clearBag(){
    setCart({})
    setConfirmClear(false)
    try {sessionStorage.removeItem('ck-bag')} catch {}
  }
  function controls(i){
    const info=line(i)
    if(!info)return null
    const name=info.name
    return <div className="ck-stepper">
      {cart[i]>0 && <><button type="button" aria-label={'Remove '+name} onClick={()=>change(i,-1)}><Minus size={16}/></button><span>{cart[i]}</span></>}
      <button type="button" aria-label={'Add '+name} onClick={()=>change(i,1)}><Plus size={16}/></button>
    </div>
  }
  return <SavedProvider user={user}>
    <header className="site-head"><nav ref={navigation} aria-label="Main">
      {logo}
      <button className="toggle" aria-label="Navigation" aria-controls="main-links" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
      <div id="main-links" className={'links '+(open?'expanded':'')} onClick={()=>setOpen(false)}>{links}</div>
      <ThemeSwitch/>
      <AccountMenu user={user} setUser={setUser}/>
      <button className="bag-btn" onClick={()=>{setConfirmClear(false);bag.current.showModal()}}><ShoppingBag size={19}/> <span>Bag</span> <b className="bag-badge">{count}</b></button>
    </nav></header>
    {!config.online&&!architecture&&<div className="sync-note" role="status">{staticPreview?'Static design preview on GitHub Pages — live ordering, accounts and database sync require the backend API.':'Connecting to the kitchen… The first visit can take about a minute. We’ll retry automatically.'}</div>}
    {['/orders','/orders/'].includes(location.pathname)?<OrderHistory key={user?.accountId||user?.role} user={user} cart={cart} reorder={reorder}/>: /^\/about\/?$/.test(location.pathname)?<AboutPage/>:architecture?<Architecture/>:isTrack&&payment?<PaymentResult reference={payment}/>: /^\/catering\/?$/.test(location.pathname)?<CateringPage/>:isTrack?<Tracking/>:isCheckout?<Checkout offer={offer} key={user?.accountId||user?.role||"guest"} user={user} cart={cart} total={total} edit={()=>bag.current.showModal()}/>:isMenu?<MenuPage addPair={addPair} add={change} showBag={()=>{setConfirmClear(false);bag.current.showModal()}}/>:<Home controls={controls} addMeal={addPair}/> }
    {count>0&&(isMenu||location.pathname==='/')&&<button className="quick-bag" onClick={()=>{setConfirmClear(false);bag.current.showModal()}}>
      <ShoppingBag size={19}/> View bag ({count}) <strong>{money(total)}</strong>
    </button>}
    {!architecture&&<ChatWidget key={'chat-'+(user?.accountId||user?.role||"guest")} items={items} packages={packages} cartCount={count} add={change}/>}
    <footer>
      <div className="foot">
        <div>{logo}<p>Risky Burger, Shawarma, Noodles and chilled Zobo for one or a crowd.</p></div>
        <div><b>EXPLORE</b>{links}</div>
        <div><b>QUICK LINKS</b><button onClick={()=>bag.current.showModal()}>View bag ({count})</button><a href="/catering">Plan an event</a><a href="#privacy">Privacy</a></div>
      </div>
      <details id="privacy"><summary>How we use your information</summary><p>We use your contact details, order and delivery information to fulfil orders and respond to enquiries. Favourites and addresses you choose to save are linked to your account until you remove them. Menu chat may send your question and recent conversation to Groq for AI replies. Please keep private details out of chat. Your bag is stored in this browser tab. If you send a payment screenshot, only authorized staff can review it. Crop out balances and unrelated transactions before uploading.</p></details>
      <div className="base">© {new Date().getFullYear()} Clutch Kitchen<a href="#top">Back to top <ArrowUp size={16}/></a></div>
    </footer>
    <dialog className="cart-drawer" ref={bag} aria-label="Your bag">
      <div className="cart-heading">
        <div><div className="flow-label">Clutch Kitchen</div><h2>Your <em>bag</em></h2><small>{count===0?'Nothing added yet':`${count} ${count===1?'item':'items'} ready to order`}</small></div>
        <div className="cart-head-actions">
          {count>0&&!confirmClear&&<button type="button" className="clear-bag" onClick={()=>setConfirmClear(true)}><Trash2 size={15}/> Clear</button>}
          {confirmClear&&<span className="clear-confirm">Clear all? <button type="button" onClick={clearBag}>Yes</button> <button type="button" onClick={()=>setConfirmClear(false)}>No</button></span>}
          <button type="button" className="cart-close" aria-label="Close" onClick={()=>bag.current.close()}><X size={19}/></button>
        </div>
      </div>
      <div className="cart-lines">
        {!count && <div className="cart-empty">
          <ShoppingBag size={42}/>
          <h3>Your bag is empty</h3>
          <p>Pick a Risky Burger, Shawarma, Noodles or chilled Zobo to start your order.</p>
          <a className="cta" href="/menu" onClick={()=>bag.current.close()}>Explore the menu <ArrowDownRight size={18}/></a>
        </div>}
        {Object.keys(cart).map(i=>{
          const info=line(i)
          if(!info)return null
          const qty=cart[i]
          return <article className="cart-item" key={i}>
            <img src={info.image} alt={info.name}/>
            <div className="bag-info">
              <span className="bag-cat">{info.category}</span>
              <h4>{info.name}</h4>
              {info.freeChoice&&<div className="bag-meta">Free request: <b>{info.freeChoice}</b></div>}
              {info.extrasList.length>0&&<ul className="bag-extras">
                {info.extrasList.map(ex=><li key={ex.name}>+ {ex.name} <span>{money(ex.price)}</span></li>)}
              </ul>}
              <div className="bag-calc">
                {info.extrasTotal>0
                  ? `${money(info.basePrice)} base + ${money(info.extrasTotal)} extras = ${money(info.price)} each`
                  : `${money(info.basePrice)} each`}
              </div>
              <div className="bag-row">
                {controls(i)}
                <b className="bag-line-total" key={qty}>{money(info.price*qty)}</b>
                <button type="button" className="delete-line" aria-label={'Remove all '+info.name} onClick={()=>change(i,-qty)}><Trash2 size={16}/></button>
              </div>
            </div>
          </article>
        })}
        {suggestDrink&&<div className="bag-pair">
          <img src={items[drink].image} alt=""/>
          <div><small>Pair it with</small><b>{items[drink].name}</b></div>
          <button type="button" onClick={()=>change(drink,1)} aria-label={'Add '+items[drink].name}><Plus size={16}/>{money(items[drink].price)}</button>
        </div>}
      </div>
      {count>0&&<div className="bag-actions"><KitchenStatus/>
        <div className="bag-summary">
          <div><span>Base items ({count})</span><b>{money(summary.baseSubtotal)}</b></div>
          {summary.extrasSubtotal>0&&<div><span>Add-ons &amp; extras</span><b>{money(summary.extrasSubtotal)}</b></div>}
          <Discount offer={offer}/>
          <div className="bag-grand" aria-live="polite"><span>Subtotal</span><b>{money(total)}</b></div>
        </div>
        <small className="bag-delivery-note">Free pickup{Object.keys(config.fees).length>0&&' · Delivery from '+money(Math.min(...Object.values(config.fees)))}</small>
        {isCheckout
          ?<button type="button" className="cta bag-cta" onClick={()=>bag.current.close()}>Done editing</button>
          :<a className="cta bag-cta" href="/checkout">Proceed to checkout <ArrowDownRight size={19}/></a>}
        {isMenu
          ?<button type="button" className="continue" onClick={()=>bag.current.close()}>Add more items</button>
          :<a className="bag-browse" href="/menu">Browse full menu →</a>}
      </div>}
    </dialog>
  </SavedProvider>
}
const root=createRoot(document.getElementById('root'))
async function start(){
  const splash=document.getElementById('welcome')
  if(location.pathname.replace(/\/$/,'')==='/reset-password'){splash.remove();root.render(<ResetPage/>);return}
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
