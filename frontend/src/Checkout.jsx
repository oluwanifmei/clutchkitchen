import {PolicyNotice} from './Policies'
import {CodeField,Discount} from './Offers'
import {KitchenStatus} from './Kitchen'
import {AddressBook} from './Saved'
import {startPreview} from './Tracking'
import {useEffect,useRef,useState} from 'react'
import {Bike,Store,Landmark,CreditCard,ArrowRight,ArrowLeft,ShoppingBag} from 'lucide-react'
import {api,config} from './store'
import {line,cartSummary,money,items} from './MenuPage'
import './checkout.css'


export default function Checkout({cart,total,edit,user,offer}){
  const attempt=useRef(null)
  const [delivery,setDelivery]=useState(true)
  const [address,setAddress]=useState('')
  const [zone,setZone]=useState('')
  const [method,setMethod]=useState(()=>config.bankReady?'bank_transfer':config.test?'paystack_test':'demo')
  const [review,setReview]=useState(null)
  const [failed,setFailed]=useState(false)
  useEffect(()=>setReview(null),[cart])
  useEffect(()=>{
    if(method==='demo'&&(config.bankReady||config.test))setMethod(config.bankReady?'bank_transfer':'paystack_test')
    if(method==='bank_transfer'&&!config.bankReady)setMethod(config.test?'paystack_test':'demo')
    if(method==='paystack_test'&&!config.test)setMethod(config.bankReady?'bank_transfer':'demo')
  },[config.bankReady,config.test])
  const blocked=import.meta.env.PROD&&method==='demo'
  const closed=config.kitchen?.accepting===false
  const fees=config.fees
  const fee=delivery?fees[zone]:0
  const amount=fee===undefined?'—':money(total+fee)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function proceed(event){
    event.preventDefault()
    if(blocked||busy||closed||!config.online||offer.pending||offer.quote?.failed)return
    setError('')
    const data=Object.fromEntries(new FormData(event.currentTarget))
    const selections=Object.entries(cart).map(([key,quantity])=>{
      const [index,choice=0,...extras]=key.split(':')
      const product=items[index]
      return {id:product.id,choice:product.choices[choice],quantity,extras}
    })
    if(method==='paystack_test'&&config.test){
      if(busy)return
      setBusy(true)
      try{
        const result=await api('payments/initialize',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...data,saveToAccount:user?.role==='customer',delivery,zone,code:offer.quote?.usedCode?offer.code:undefined,items:selections,expected:total+fee})})
        sessionStorage.setItem('ck-checkout:'+result.reference,JSON.stringify(cart))
        location.assign(result.url)
      }catch(err){
        if(err.message==='409')offer.retry()
        setError(err.message==='409'?'Prices or offers changed. Refresh to review your total before ordering.':err.message==='423'?'The kitchen stopped taking orders. Your bag is saved.':'Unable to start Paystack test checkout. Check availability and prices, then try again.')
        setBusy(false)
      }
      return
    }
    if(method==='bank_transfer'&&config.bankReady){
      if(busy)return
      setBusy(true)
      try{
        const payload={...data,saveToAccount:user?.role==='customer',delivery,zone,code:offer.quote?.usedCode?offer.code:undefined,items:selections,expected:total+fee}
        const fingerprint=JSON.stringify(payload)
        if(attempt.current?.fingerprint!==fingerprint)attempt.current={fingerprint,key:crypto.randomUUID()}
        const result=await api('orders',{credentials:'include',method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...payload,checkoutKey:attempt.current.key})})
        try{sessionStorage.removeItem('ck-bag')}catch{}
        location.assign('/track?payment='+result.reference)
      }catch(err){
        if(err.message==='409')offer.retry()
        setError(err.message==='409'?'Prices or offers changed. Refresh to review your total before ordering.':err.message==='423'?'The kitchen stopped taking orders. Your bag is saved.':err.message==='401'?'Please sign in again to save this order.':'Unable to place bank transfer order. Check availability, details and prices, then try again.')
        setBusy(false)
      }
      return
    }
    if(import.meta.env.PROD)return
    setReview({...data,reference:'DEMO-'+crypto.randomUUID().slice(0,8).toUpperCase()})
    setFailed(false)
    window.scrollTo(0,0)
  }
  const hasRealPayment=config.bankReady||config.test
  if(!Object.keys(cart).length)return <main id="top" className="checkout checkout-order"><section className="empty">
    <ShoppingBag size={48}/><h2>Your bag is <em>empty</em></h2>
    <a href="/menu" className="cta">Explore the menu <ArrowRight/></a>
  </section></main>
  return <main id="top" className="checkout checkout-order">
    <div className="checkout-head"><section>
      <a href="/menu"><ArrowLeft size={17}/> Menu</a>
      <h1>{review?<>Review <em>order</em></>:<>Check<em>out</em></>}</h1>
      <ol className="flow-path" aria-label="Order progress">
        <li>Bag</li><li aria-current="step">{review?'Review':'Details'}</li><li>Payment</li>
      </ol>
    </section></div>
    <section className="checkout-grid">
      <form id="details" hidden={!!review} onSubmit={proceed}>
        <div className="panel">
          <h3>Delivery or <em>pickup?</em></h3>
          <div className="methods">
            <button type="button" aria-pressed={delivery} onClick={()=>setDelivery(true)}><Bike/><span>Delivery<small aria-hidden="true">From {money(Math.min(...Object.values(fees)))}</small></span></button>
            <button type="button" aria-pressed={!delivery} onClick={()=>setDelivery(false)}><Store/><span>Pickup<small aria-hidden="true">Free at the kitchen</small></span></button>
          </div>
          {delivery?<div className="zone-fields fields">
            {user?.role==='customer'&&<AddressBook draft={{address,zone}} select={row=>{setAddress(row.address);setZone(row.zone)}}/>}
            <label>Delivery area<select required value={zone} onChange={e=>setZone(e.target.value)}>
              <option value="">Select a delivery area</option>
              {Object.entries(fees).map(([name,value])=><option key={name} value={name}>{name} · {money(value)}</option>)}
            </select></label>
            <label>Delivery address<input name="address" maxLength={240} value={address} onChange={e=>setAddress(e.target.value)} autoComplete="street-address" required pattern=".*\S.*" placeholder="House number, street and area"/></label>
            <small className="zone-list">Area missing? <a href="/about#contact">Contact the kitchen</a> before ordering, or choose free pickup.</small>
          </div>:<p>Free pickup · {config.profile.location||'Clutch Kitchen'}{config.profile.opening_hours&&<><br/>{config.profile.opening_hours}</>}</p>}
        </div>
        <div className="panel">
          <h3>Your <em>details</em></h3>
          <div className="fields">
            <label>Full name<input required name="customer" defaultValue={user?.role==="customer"?user.name:""} autoComplete="name" pattern=".*\S.*" placeholder="Your name"/></label>
            <label>Phone number<input required name="phone" type="tel" autoComplete="tel" pattern="(?:0|\+234)\s*[789](?:\s*\d){9}" title="Enter a Nigerian mobile number, e.g. 08012345678" placeholder="0801 234 5678"/></label>
            <label>Email {method==='paystack_test'?"":"(optional)"}<input required={method==='paystack_test'} type="email" name="email" defaultValue={user?.role==="customer"?user.email:""} autoComplete="email" placeholder="you@example.com"/></label>
            <label>Order notes (optional)<input name="notes" placeholder="Any special requests?"/></label>
          </div>
        </div>
        <div className="panel">
          <h3>Payment <em>method</em></h3>
          <div className="methods">
            <button type="button" disabled={!config.bankReady} aria-pressed={method==='bank_transfer'} onClick={()=>setMethod('bank_transfer')}><Landmark/> Bank transfer</button>
            {config.test&&<button type="button" disabled={!config.test} aria-pressed={method==='paystack_test'} onClick={()=>setMethod('paystack_test')}><CreditCard/> Paystack</button>}
          </div>
          {method==='bank_transfer'&&<p>The kitchen’s bank details appear after you place the order. Transfer the exact total within 30 minutes, then let us know you’ve paid.</p>}
          {method==='paystack_test'&&<p>Pay securely with card, transfer or USSD via Paystack test checkout (no real money charged).</p>}
          {blocked?<p role="alert">Payments are temporarily unavailable. Your bag is saved.</p>:!hasRealPayment&&<p>Neither live bank transfer details nor Paystack test keys are configured yet. You can still place a practice demo order below.</p>}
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
        <KitchenStatus/>
        <div className="bill"><h3>Order <em>summary</em></h3><button className="back" onClick={()=>{setReview(null);edit()}}>Edit bag</button></div>
        {Object.entries(cart).map(([key,n])=>{
          const item=line(key)
          if(!item)return null
          return <div className="order-item" key={key}>
            <img src={item.image} alt={item.name}/>
            <div><b>{n} × {item.name}</b><br/>
              <small>{item.freeChoice}{item.extrasList.length>0?` · +${item.extrasList.map(e=>`${e.name} (${money(e.price)})`).join(', ')}`:''}</small><br/>
              <small>{money(item.price)} each{item.extrasTotal>0?` (base ${money(item.basePrice)} + extras ${money(item.extrasTotal)})`:''}</small>
            </div>
            <b>{money(item.price*n)}</b>
          </div>
        })}
        {(()=>{const s=cartSummary(cart);return <>
          <div className="bill">Items ({s.itemCount})<b>{money(s.baseSubtotal)}</b></div>
          {s.extrasSubtotal>0&&<div className="bill">Add-ons &amp; extras<b>{money(s.extrasSubtotal)}</b></div>}
        </>})()}
        {cartSummary(cart).extrasSubtotal>0&&<div className="bill">Subtotal<b>{money(total)}</b></div>}
        {hasRealPayment&&<CodeField offer={offer}/>}
        <Discount offer={offer}/>
        <div className="bill">{delivery?'Delivery fee':'Pickup'}<b>{delivery?fee===undefined?'Choose an area':money(fee):'Free'}</b></div>
        <div className="bill grand" aria-live="polite">Total<b key={amount}>{amount}</b></div>
        {!review&&<><div className="bank">{method==='paystack_test'?<CreditCard size={19}/>:<Landmark size={19}/>} {method==='paystack_test'?'Paystack test mode':method==='bank_transfer'?'Manual bank transfer':blocked?'Payments unavailable':'Demo checkout · No charge'}</div>
        {error&&<p role="alert">{error}</p>}
        <PolicyNotice order/><button form="details" disabled={blocked||busy||closed||!config.online||offer.pending||offer.quote?.failed} type="submit" className="cta">{blocked?'Checkout unavailable':closed?config.kitchen.label:busy?'Placing order…':method==='paystack_test'?'Pay with Paystack (test)':method==='bank_transfer'?'Place order & view bank details':'Review order'} <ArrowRight size={20}/></button></>}
      </aside>
    </section>
  </main>
}
