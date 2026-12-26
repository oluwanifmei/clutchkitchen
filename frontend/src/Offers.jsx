import {useEffect,useState} from 'react'
import {TicketPercent,Plus,ArrowRight,Tag} from 'lucide-react'
import {api,config,notifyStore} from './store'
import {items,line,money} from './MenuPage'
import './offers.css'

const kinds={promotion:'Automatic promotion',code:'Discount code',combo:'Meal combo'}
const value=o=>o.percent?o.amount+'%':money(o.amount)
const date=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Lagos'})

export function useOffer(cart,subtotal){
  const [code,apply]=useState('')
  useEffect(()=>{if(!subtotal)apply('')},[subtotal])
  const [result,setResult]=useState(null)
  const [retry,refresh]=useState(0)
  const lines=Object.entries(cart).map(([key,quantity])=>{
    const item=line(key)
    return {id:item?.id,quantity,choice:item?.freeChoice,extras:item?.extrasList.map(x=>x.name)}
  })
  const needed=!!(config.online&&lines.length&&(code||config.offers?.length))
  const body=JSON.stringify({items:lines,code})
  const key=JSON.stringify([body,subtotal,config.offers,retry])
  useEffect(()=>{
    if(!needed)return
    let live=true
    const timer=setTimeout(async()=>{
      try{
        const quote=await api('quote',{method:'POST',headers:{'Content-Type':'application/json'},body})
        if(quote.subtotal!==subtotal)throw Error()
        if(live)setResult({...quote,key})
      }catch{if(live)setResult({key,failed:true})}
    },160)
    return ()=>{live=false;clearTimeout(timer)}
  },[needed,key])
  const quote=needed&&result?.key===key?result:null
  return {code,apply,quote,discount:quote?.discount||0,pending:needed&&!quote,retry:()=>refresh(n=>n+1)}
}

export function Discount({offer}){
  const {quote,discount,pending}=offer
  if(pending)return <div role="status">Checking savings…</div>
  if(quote?.failed)return <div role="alert">Unable to check savings. <button type="button" onClick={offer.retry}>Retry</button></div>
  return discount>0?<div className="bill deal-saving"><span>{quote.title}</span><b>−{money(discount)}</b></div>:null
}

export function CodeField({offer}){
  const [text,type]=useState(offer.code)
  const {code,quote,pending}=offer
  return <div className="deal-code">
    <label htmlFor="offer-code"><TicketPercent size={19}/>Discount code</label>
    <div><input id="offer-code" placeholder="Enter code" maxLength={24} value={text}
      onChange={e=>{if(code)offer.apply('');type(e.target.value.toUpperCase())}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();offer.apply(text.trim())}}}/>
      {code&&code===text.trim()?<button type="button" onClick={()=>{type('');offer.apply('')}}>Remove</button>:
        <button type="button" disabled={!text.trim()||pending} onClick={()=>offer.apply(text.trim())}>Apply</button>}</div>
    <small role="status">{code&&quote&&!quote.failed?(quote.usedCode?code+' applied':quote.discount?'Code not applied. Your best eligible offer is already included.':'Code unavailable or minimum spend not met.'):'One offer per order. Delivery fees are separate.'}</small>
  </div>
}

export function Deals({addPair}){
  if(!config.online)return null
  const cards=(config.offers||[]).map(o=>{
    const pair=[o.first_id,o.second_id].map(id=>items.findIndex(p=>p?.available&&p.id===id))
    const [a,b]=pair.map(i=>items[i])
    const combo=o.kind==='combo'
    if(combo&&(!a||!b||a.price+b.price<=o.amount))return null
    return <div className="deal-card" key={o.id}>
      {combo?<div className="deal-pair"><img src={a.image} alt=""/><img src={b.image} alt=""/></div>:<TicketPercent size={36}/>}
      <div className="deal-copy"><small>{combo?'Meal combo':'Kitchen special'} · Until {date(o.ends)}</small>
        <h3>{o.title}</h3>
        {combo?<><div>{a.name} + {b.name}</div><strong>{value(o)} <s>{money(a.price+b.price)}</s></strong></>:
          <strong>{value(o)} off {o.minimum?'from '+money(o.minimum):'food orders'}</strong>}
      </div>
      {combo&&addPair?<button onClick={()=>addPair(pair)}><Plus size={17}/>Add combo</button>:
        !addPair?<a href="/menu#offers">View menu <ArrowRight size={16}/></a>:<b>No code needed</b>}
    </div>
  }).filter(Boolean)
  if(!cards.length)return null
  return <section className="deals" id="offers"><h2>Kitchen <em>offers</em></h2>
    <div className="deal-note">Your best eligible saving applies automatically. Combos use standard portions. Extras cost more.</div>
    <div className="deal-grid">{cards}</div></section>
}

export function OfferManager({db,request,update}){
  const [draft,edit]=useState(null)
  const [busy,wait]=useState(false)
  const [message,say]=useState('')
  const [remove,confirm]=useState(null)
  const available=db.products.filter(p=>p.available)
  const today=new Date(Date.now()+3600000).toISOString().slice(0,10)
  const change=fields=>edit({...draft,...fields})
  async function save(data){
    if(busy)return
    wait(true);say('')
    try{
      await request('offers',data)
      notifyStore()
      edit(null);confirm(null)
      update(await request('dashboard'))
      say('Offers updated.')
    }catch(err){say(err.message==='409'?'That code is already in use.':err.message==='400'?'Check the dates and amounts. Choose two different available dishes and a combo price below their total.':'Unable to confirm changes. Refresh and check the offer.')}
    finally{wait(false)}
  }
  const combo=draft?.kind==='combo'
  const pairTotal=combo&&['first_id','second_id'].reduce((n,k)=>n+Number(available.find(p=>p.id===draft[k])?.price||0),0)
  return <div className="box offer-manager">
    <div className="deal-heading"><h2>Kitchen offers</h2>
      {!draft&&<button onClick={()=>{say('');edit({title:'',kind:'promotion',amount:'',percent:true,minimum:0,enabled:false,starts:today,ends:today})}}><Plus size={18}/>New offer</button>}
    </div>
    <div className="deal-note">One saving per order. The highest eligible discount wins. Dates include the last day, in Ibadan time.</div>
    {draft?<form className="deal-editor" onSubmit={e=>{e.preventDefault();save({...draft,amount:Number(draft.amount),minimum:Number(draft.minimum)})}}>
      <label>Offer type<select value={draft.kind} onChange={e=>change({kind:e.target.value,percent:false,amount:'',minimum:0})}>{Object.entries(kinds).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
      <label>Offer name<input required maxLength={60} value={draft.title} placeholder="Friday favourites" onChange={e=>change({title:e.target.value})}/></label>
      {draft.kind==='code'&&<label>Private code<input required pattern="[A-Z0-9_\-]{3,24}" placeholder="CLUTCH10" value={draft.code||''} onChange={e=>change({code:e.target.value.toUpperCase()})}/></label>}
      {combo?['first_id','second_id'].map((k,i)=><label key={k}>Dish {i+1}<select required value={draft[k]||''} onChange={e=>change({[k]:Number(e.target.value)})}><option value="">Select a dish</option>
        {available.map(p=><option key={p.id} value={p.id}>{p.name} · {money(p.price)}</option>)}</select></label>):
        <label>Discount type<select value={draft.percent?'percent':'fixed'} onChange={e=>change({percent:e.target.value==='percent'})}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></select></label>}
      <label>{combo?'Combo price (₦)':draft.percent?'Discount (%)':'Discount (₦)'}<input type="number" required min="1" max={draft.percent?99:10000000} value={draft.amount} onChange={e=>change({amount:e.target.value})}/></label>
      {combo?<div>Regular price · {money(pairTotal)}</div>:<label>Minimum food spend (₦)<input type="number" min="0" max="10000000" required value={draft.minimum} onChange={e=>change({minimum:e.target.value})}/></label>}
      {['starts','ends'].map(k=><label key={k}>{k==='starts'?'Starts':'Ends'}<input type="date" required min={k==='ends'?draft.starts:undefined} value={draft[k]} onChange={e=>change({[k]:e.target.value})}/></label>)}
      <label className="deal-check"><input type="checkbox" checked={draft.enabled} onChange={e=>change({enabled:e.target.checked})}/>Enable on selected dates</label>
      <div className="deal-buttons"><button disabled={busy}>Save offer</button><button disabled={busy} type="button" onClick={()=>{edit(null);say('')}}>Cancel</button></div>
    </form>:<div className="deal-list">
      {!db.offers.length&&<div className="deal-empty"><Tag/>Set up a seasonal offer, a private code or a two-dish combo.</div>}
      {db.offers.map(o=>{
        const products=[o.first_id,o.second_id].map(id=>available.find(p=>p.id===id))
        const unavailable=o.kind==='combo'&&(!products.every(Boolean)||products[0].price+products[1].price<=o.amount)
        return <div key={o.id} className="deal-record"><div>
          <small>{!o.enabled?'Off':o.ends<o.today?'Expired':unavailable?'Check dishes':o.starts>o.today?'Scheduled':'Live'} · {kinds[o.kind]}</small>
          <h3>{o.title}</h3><strong>{o.code&&o.code+' · '}{value(o)}{o.kind==='combo'?' for both':' off'}{o.minimum?' from '+money(o.minimum):''}</strong>
          {o.kind==='combo'&&<div>{products.map(p=>p?.name||'Unavailable').join(' + ')}</div>}
          <div>{date(o.starts)} – {date(o.ends)}</div></div>
          <div className="deal-buttons">{remove===o.id?<><button disabled={busy} onClick={()=>save({id:o.id,action:'delete'})}>Confirm deletion</button><button onClick={()=>confirm(null)}>Cancel</button></>:<>
            <button disabled={busy} onClick={()=>{say('');edit(o)}}>Edit</button>
            <button disabled={busy} onClick={()=>save({id:o.id,action:'toggle',enabled:!o.enabled})}>{o.enabled?'Pause':'Enable'}</button>
            <button disabled={busy} onClick={()=>confirm(o.id)}>Delete</button></>}</div>
        </div>
      })}
    </div>}
    <div role="status">{message}</div>
  </div>
}
