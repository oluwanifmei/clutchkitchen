import Stories from './Stories'
import MealFinder from './MealFinder'
import {reactions} from './Taste'
import {Deals} from './Offers'
import {KitchenStatus} from './Kitchen'
import {Favourite} from './Saved'
import {useState,useRef,useEffect} from 'react'
import {Pause,Play,Store,ChevronDown,ZoomIn,X} from 'lucide-react'
import {ArrowRight, ArrowUpRight, Utensils, ShoppingBag, Wallet, Bike, ChefHat,Shuffle} from 'lucide-react'
import {items,money} from './MenuPage'
import {About} from './Pages'
import {config} from './store'
import FeedbackButton from './FeedbackForm'
import './home.css'

function Seal(){
  return <svg className="ck-seal" viewBox="0 0 120 120" aria-hidden="true">
    <defs><path id="seal-ring" d="M60 60m-42 0a42 42 0 1 1 84 0a42 42 0 1 1 -84 0"/></defs>
    <circle cx="60" cy="60" r="59" fill="#f9bc09"/>
    <circle cx="60" cy="60" r="54" fill="none" stroke="#004443"/>
    <text fill="#003f40" fontSize="10.5" fontWeight="850" letterSpacing="1.6">
      <textPath href="#seal-ring" textLength="261">CLUTCH KITCHEN ✦ CLUTCH KITCHEN ✦ </textPath>
    </text>
    <ChefHat x={36} y={36} width={48} height={48} color="#003f40" strokeWidth={1.5}/>
  </svg>
}

function Spotlight({available,controls}){
  const [pick,setPick]=useState(null)
  const featuredWrap=available.find(p=>p.category==='Shawarma'&&p.image==='/5.jpg')
  const picks=Array.from(new Set(available.map(p=>p.category))).map(category=>
    category==='Shawarma'&&featuredWrap?featuredWrap:available.find(p=>p.category===category&&p.name!=='Single Egg')||available.find(p=>p.category===category)
  )
  const dish=available.find(p=>p.id===pick)||picks.find(p=>p.category==='Shawarma')||picks[0]
  const others=available.filter(p=>p.id!==dish?.id)
  const [paused,setPaused]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hidden,setHidden]=useState(document.hidden)
  const [holding,setHolding]=useState(false)
  const [previous,setPrevious]=useState(null)
  const position=picks.findIndex(p=>p.category===dish?.category)
  const next=picks[(position+1)%picks.length]
  const playing=!paused&&!hidden&&!holding&&picks.length>1
  function choose(id){
    if(id===dish?.id)return
    setPrevious(dish?.image)
    setPick(id)
  }
  useEffect(()=>{
    const visibility=()=>setHidden(document.hidden)
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    const stop=()=>{if(motion.matches)setPaused(true)}
    document.addEventListener('visibilitychange',visibility)
    motion.addEventListener('change',stop)
    return ()=>{
      document.removeEventListener('visibilitychange',visibility)
      motion.removeEventListener('change',stop)
    }
  },[])
  useEffect(()=>{
    if(!playing)return
    const image=new Image()
    image.src=next.image
    const timer=setTimeout(()=>{
      if(image.complete&&image.naturalWidth) {
        setPrevious(dish.image)
        setPick(next.id)
      }else setPaused(true)
    },6000)
    return ()=>clearTimeout(timer)
  },[playing,dish?.id,dish?.image,next?.id,next?.image])
  function surprise(){
    choose(others[Math.floor(Math.random()*others.length)].id)
  }
  return <div className="ck-spotlight">
    <div className="hero-plate">
      <img key={dish?.id??'hero'} src={dish?.image||'/5.jpg'} alt={dish?.name||'Two freshly grilled Clutch Kitchen shawarma wraps'} fetchPriority="high"/>
      {previous&&previous!==dish?.image&&<img key={'out-'+dish?.id} className="ck-outgoing" src={previous} alt="" onAnimationEnd={()=>setPrevious(null)}/>}
      {picks.length>1&&<button className="ck-play" type="button" aria-label={paused?'Play featured dishes':'Pause featured dishes'} onClick={()=>setPaused(!paused)}>
        {paused?<Play size={16}/>:<Pause size={16}/>}
        <span>{position+1} / {picks.length}</span>
        {playing&&<i key={dish?.id}/>}
      </button>}
      {dish?.category==='Shawarma'&&<svg className="ck-steam" aria-hidden="true" viewBox="0 0 100 70">
        <path d="M25 65C45 40 4 39 25 15"/>
        <path d="M49 61C72 38 29 27 53 3"/>
        <path d="M76 68C93 48 58 42 78 22"/>
      </svg>}
      <Seal/>
      <svg className="ck-glints" viewBox="0 0 82 78" aria-hidden="true">
        <path d="M36 5Q37 34 59 36Q37 38 36 67Q34 38 13 36Q34 34 36 5Z"/>
        <path d="M66 40Q67 56 80 57Q67 58 66 74Q65 58 53 57Q65 56 66 40Z"/>
        <path d="M9 1Q10 11 18 12Q10 13 9 23Q8 13 0 12Q8 11 9 1Z"/>
      </svg>
      {others.length>0&&<button className="ck-shuffle" onClick={surprise}><Shuffle size={17}/> Surprise me</button>}
    </div>
    <div className="plate-tabs" role="group" aria-label="Featured dishes">
      {picks.map(p=><button key={p.id} aria-pressed={p.category===dish?.category} onClick={()=>choose(p.id)}>{p.category}</button>)}
    </div>
    <div aria-live={paused?"polite":"off"} onMouseEnter={()=>setHolding(true)} onMouseLeave={()=>setHolding(false)} onFocus={()=>setHolding(true)} onBlur={()=>setHolding(false)}>
      {dish&&<div className="ck-pick" key={dish.id}>
        <div><h3>{dish.name}</h3><b>{money(dish.price)}</b></div>
        {controls(dish.i)}
      </div>}
    </div>
  </div>
}

function Services(){
  const [active,setActive]=useState(null)
  const info=config.profile
  const entries=[
    [Store,'Pickup',info.location],
    [Bike,'Delivery',info.service_areas]
  ].filter(([, ,value])=>value)
  const selected=entries.find(([,name])=>name===active)
  return <div className="ck-services"><section aria-label="Kitchen services">
    <div className="ck-services-row">
      {entries.map(([Icon,name])=><button key={name} aria-controls="service-info" aria-expanded={active===name}
        onClick={()=>setActive(active===name?null:name)}><Icon/>{name}<ChevronDown size={16}/></button>)}
      <a href="/catering"><Utensils/>Catering<ArrowUpRight size={16}/></a>
    </div>
    <div id="service-info" aria-live="polite">{selected&&<div key={active}>
      <b>{active==='Pickup'?'Collect from':'We deliver to'}</b> {selected[2]}
      {active==='Pickup'&&info.opening_hours&&<div>{info.opening_hours}</div>}
    </div>}</div>
  </section></div>
}

function DishPhoto({dish}){
  const dialog=useRef(null)
  return <>
    <button className="ck-photo" aria-label={'View '+dish.name} onClick={()=>dialog.current.showModal()}>
      <img src={dish.image} alt={dish.name}/><ZoomIn size={19}/>
    </button>
    <dialog className="ck-closer" ref={dialog} aria-label={dish.name}>
      <button aria-label="Close photo" onClick={()=>dialog.current.close()}><X size={20}/></button>
      <img src={dish.image} alt={dish.name} loading="lazy"/>
      <div><h3>{dish.name}</h3><strong>{money(dish.price)}</strong></div>
    </dialog>
  </>
}

export default function Home({controls,addMeal}){
  const available=items.map((p,i)=>({...p,i})).filter(p=>p.available)
  const hits=available.filter(p=>p.featured).slice(0,2)
  const more=available.filter(p=>!hits.includes(p)).slice(0,4)
  const steps=[
    [Utensils,'Choose','Pick a dish and make it yours.'],
    [ShoppingBag,'Order','Review your bag and choose pickup or delivery.'],
    [Wallet,config.bankReady?'Transfer':config.test?'Test payment':'Review',config.bankReady?'Use the bank details on your order, then send your receipt.':config.test?'Use Paystack in test mode.':'Check your demo total. No payment is taken.'],
    [Bike,'Track','Follow your order from the kitchen to handoff.']
  ]
  return <main id="top" className="home-page">
    <section className="hero">
      <div className="ck-hero-inner">
        <div className="hero-copy">
          <div className="eyebrow">Agbowo, Ibadan · Pickup & delivery</div>
          <h1>BIG BITES.<br/><span>NO DULLING.<svg className="ck-stroke" viewBox="0 0 350 22" aria-hidden="true">
            <path pathLength="1" d="M4 17 Q126 -2 345 9 Q243 6 185 16"/>
          </svg></span></h1>
          <p>Grilled shawarma, loaded Risky Burgers and spicy noodles. Finish with an ice-cold Zobo.</p>
          <KitchenStatus/>
            <div className="hero-links"><a className="cta" href="/menu">{config.kitchen?.accepting===false?"Browse menu":"Order now"} <ArrowRight size={19}/></a><a href="/catering">Plan an event <ArrowUpRight size={17}/></a></div>
        </div>
        <Spotlight available={available} controls={controls}/>
      </div>
    </section>
    <Services/>
    <Stories available={available} addMeal={addMeal}/>
    <Deals/>
    {available.length>0&&<MealFinder available={available} addMeal={addMeal}/>}
    {hits.length>0&&<section id="bestsellers">
      <div className="eyebrow">Kitchen favourites</div>
      <h2>Our <em>bestsellers</em></h2>
      <div className="ck-favourites">{hits.map(p=><article key={p.id}>
        <DishPhoto dish={p}/><Favourite item={p}/>
        <div className="dish-caption"><div><h3>{p.name}</h3><p>{p.desc}</p></div>
        <div className="dish-order"><strong>{money(p.price)}</strong>{controls(p.i)}</div></div>
      </article>)}</div>
    </section>}
    <section id="menu">
      <div className="menu-title"><h2>Explore the <em>menu</em></h2><a href="/menu">View full menu <ArrowRight size={18}/></a></div>
      <div className="cards">{more.map(p=><article key={p.id}>
        <Favourite item={p}/><img loading="lazy" src={p.image} alt={p.name}/>
        <div className="menu-text"><h3>{p.name}</h3><p>{p.desc}</p><strong>{money(p.price)}</strong></div>
        {controls(p.i)}
      </article>)}</div>
      <small>{config.online?'Prices in naira':'Prices may be out of date'} · Photos for illustration</small>
    </section>
    {available.some(p=>p.category==='Noodles'||p.category==='Indomie')&&<section className="noodle-feature">
      <img src="/noodles.jpg" alt="Nigerian spiced noodles with boiled egg and vegetables" loading="lazy"/>
      <div><div className="eyebrow">Spicy Noodles</div>
        <h2>Turn up <em>the heat.</em></h2>
        <p>Start with 1 pack (₦600) or 2 packs + 1 egg (₦1,500). Veggies, onions &amp; extra spice are free — add chicken, turkey, prawn, beef or plantain.</p>
        <a href="/menu#noodles" className="cta">Explore Noodles <ArrowRight size={18}/></a>
      </div>
    </section>}
    <div className="ck-process"><section>
      <h2>How it <em>works</em></h2>
      <ol>{steps.map(([Icon,name,desc],i)=><li key={name}><div><Icon size={24}/><b>0{i+1}</b></div><h3>{name}</h3><p>{desc}</p></li>)}</ol>
    </section></div>
    <section className="ck-events" id="catering">
      <img src="/sharing.jpg" loading="lazy" alt="A sharing plate of sliced wraps, dips and vegetables"/>
      <div><div className="eyebrow">Event catering</div>
        <h2>Bring everyone<br/><em>to the table.</em></h2>
        <p>From office lunches to birthday parties, choose a spread that fits your guest list.</p>
        <a className="cta" href="/catering">Plan your event <ArrowUpRight size={18}/></a>
      </div>
    </section>
    <About/>
    <section className="ck-reviews" id="reviews">
      <div className="ck-reviews-head">
        <div>
          <div className="eyebrow">Straight from our guests</div>
          <h2>Honest notes <em>from the table.</em></h2>
        </div>
        <FeedbackButton label="Write a review"/>
      </div>
      {(config.reviews||[]).length>0?<div className="ck-review-grid">
        {config.reviews.map(r=><article className="ck-review-card" key={r.id}>
          <div className="ck-review-stars" aria-label={`${r.rating} out of 5 stars`}>{reactions[r.rating-1]?.slice(1).join(' ')}<span>{r.topic}</span></div>
          {r.message!==reactions[r.rating-1]?.slice(1).join(' ')&&<blockquote>“{r.message}”</blockquote>}
          <footer><b>{r.customer_name}</b></footer>
          {r.owner_reply&&<div className="ck-owner-reply"><small>From the kitchen</small><p>{r.owner_reply}</p></div>}
        </article>)}
      </div>:<p className="ck-reviews-empty">Tried something from the kitchen? Tell us how it tasted. A single emoji is enough.</p>}
    </section>
  </main>
}
