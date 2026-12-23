import {startPreview} from './Tracking'
import {useEffect,useState} from 'react'
import {Bike,Store,Landmark,ArrowRight,ArrowLeft,ShoppingBag} from 'lucide-react'
import {api,config} from './store'
import {line,money,items} from './MenuPage'
import './checkout.css'

const fees={'Zone A':800,'Zone B':1500,'Zone C':2200}

export default function Checkout({cart,total,edit,user}){
  const [delivery,setDelivery]=useState(true)
  const [zone,setZone]=useState('')
  const [review,setReview]=useState(null)
  const [failed,setFailed]=useState(false)
  useEffect(()=>setReview(null),[cart])
  const fee=delivery?fees[zone]:0
  const amount=fee===undefined?'—':money(total+fee)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function proceed(event){
    event.preventDefault()
    const data=Object.fromEntries(new FormData(event.currentTarget))
    if(config.test){
      if(busy)return
      setBusy(true)
      try{
        const selections=Object.entries(cart).map(([key,quantity])=>{
          const [index,choice=0,...extras]=key.split(':')
          const product=items[index]
          return {id:product.id,choice:product.choices[choice],quantity,extras}
        })
        const result=await api('payments/initialize',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...data,delivery,zone,items:selections,expected:total+fee})})
        sessionStorage.setItem('ck-checkout:'+result.reference,JSON.stringify(cart))
        location.assign(result.url)
      }catch{
        setError('Unable to start test checkout. Check availability and prices, then try again.')
        setBusy(false)
      }
      return
    }
    setReview({...data,reference:'DEMO-'+crypto.randomUUID().slice(0,8).toUpperCase()})
    setFailed(false)
    window.scrollTo(0,0)
  }
  if(!Object.keys(cart).length)return <main id="top" className="checkout"><section className="empty">
    <ShoppingBag size={48}/><h2>Your bag is <em>empty</em></h2>
    <a href="/menu" className="cta">Explore the menu <ArrowRight/></a>
  </section></main>
  return <main id="top" className="checkout">
    <div className="checkout-head"><section>
      <a href="/menu"><ArrowLeft size={17}/> Menu</a>
      <h1>{review?<>Review <em>order</em></>:<>Check<em>out</em></>}</h1>
      <div>{config.test?'Paystack test mode · No real charges':'Demo only · Use sample details'}</div>
    </section></div>
    <section className="checkout-grid">
      <form id="details" hidden={!!review} onSubmit={proceed}>
        <div className="panel">
          <h3>Delivery or <em>pickup?</em></h3>
          <div className="methods">
            <button type="button" aria-pressed={delivery} onClick={()=>setDelivery(true)}><Bike/> Delivery</button>
            <button type="button" aria-pressed={!delivery} onClick={()=>setDelivery(false)}><Store/> Pickup</button>
          </div>
          {delivery?<div className="fields">
            <label>Delivery zone{config.profile.service_areas&&<small>{config.profile.service_areas}</small>}<select required value={zone} onChange={e=>setZone(e.target.value)}>
              <option value="">Select a sample zone</option>
              {Object.entries(fees).map(([name,value])=><option key={name} value={name}>{name} · {money(value)}</option>)}
            </select></label>
            <label>Delivery address<input name="address" autoComplete="street-address" required pattern=".*\S.*" placeholder="House number, street and area"/></label>
          </div>:<p>Free pickup · {config.profile.location||'Clutch Kitchen'}{config.profile.opening_hours&&<><br/>{config.profile.opening_hours}</>}</p>}
        </div>
        <div className="panel">
          <h3>Your <em>details</em></h3>
          <div className="fields">
            <label>Full name<input required name="customer" defaultValue={user?.role==="customer"?user.name:""} autoComplete="name" pattern=".*\S.*" placeholder="Your name"/></label>
            <label>Phone number<input required name="phone" type="tel" autoComplete="tel" pattern="(?:0|\+234)\s*[789](?:\s*\d){9}" title="Enter a Nigerian mobile number, e.g. 08012345678" placeholder="0801 234 5678"/></label>
            <label>Email {config.test?"":"(optional)"}<input required={config.test} type="email" name="email" defaultValue={user?.role==="customer"?user.email:""} autoComplete="email" placeholder="you@example.com"/></label>
            <label>Order notes (optional)<input name="notes" placeholder="Any special requests?"/></label>
          </div>
        </div>
      </form>
      {review&&<div className="panel transfer">
        <Landmark size={34}/><h3>Confirm your demo order</h3>
        <small>Order total</small><h2>{amount}</h2>
        <p>Check the items and total. This sends a practice order to the owner view in this browser only. No transfer is required.</p>
        <div className="bill">Reference<b>{review.reference}</b></div>
        <p><b>{review.customer}</b> · {review.phone}<br/>{delivery?zone+' · '+review.address:'Kitchen pickup'}<br/>{review.notes}</p>
        <button className="cta" onClick={()=>{
          try {startPreview(review.reference,cart,delivery,zone,fee)}
          catch {setFailed(true)}
        }}>Place demo order</button>
        {failed&&<p role="alert">Unable to save this preview. Enable site storage to try again.</p>}
        <button className="back" onClick={()=>setReview(null)}>Edit checkout details</button>
      </div>}
      <aside className="panel">
        <div className="bill"><h3>Order <em>summary</em></h3><button className="back" onClick={()=>{setReview(null);edit()}}>Edit bag</button></div>
        {Object.entries(cart).map(([key,n])=>{
          const item=line(key)
          return <div className="order-item" key={key}>
            <img src={item.image} alt=""/><div>{n} × {item.name}<br/><small>{item.details}</small></div>
            <b>{money(item.price*n)}</b>
          </div>
        })}
        <div className="bill">Subtotal<b>{money(total)}</b></div>
        <div className="bill">{delivery?'Delivery fee':'Pickup'}<b>{delivery?fee===undefined?'Select zone':money(fee):'Free'}</b></div>
        <div className="bill grand" aria-live="polite">Total<b>{amount}</b></div>
        {!review&&<><div className="bank"><Landmark size={19}/> {config.test?'Paystack test mode':'Demo checkout · No charge'}</div>
        {error&&<p role="alert">{error}</p>}
        <button form="details" disabled={busy||!config.online} type="submit" className="cta">{busy?'Opening…':config.test?'Pay with Paystack (test)':'Review order'} <ArrowRight size={20}/></button></>}
      </aside>
    </section>
  </main>
}


