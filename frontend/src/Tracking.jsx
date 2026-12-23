import {useState} from 'react'
import {Landmark, BadgeCheck, CookingPot, Bike, Store, Check, ShoppingBag, ArrowRight, Copy} from 'lucide-react'
import {money,line} from './MenuPage'
import './tracking.css'

import {findPreview as lookup,placePreview,usePreviews} from './PreviewOrders'

export function startPreview(reference,cart,delivery,zone,fee){
  const items=Object.entries(cart).map(([id,count])=>{
    const {name,details,price,image}=line(id)
    return {name,details,price,image,count}
  })
  const order={reference,items,delivery,zone:delivery?zone:'',fee,stage:0}
  placePreview(order)
}

function FindOrder({missing}){
  const [error,setError]=useState(missing)
  const recent=lookup(sessionStorage.getItem('ck-latest'))
  function find(e){
    e.preventDefault()
    const ref=e.currentTarget.reference.value.trim().toUpperCase()
    if(/^CK-[A-F0-9-]{36}$/.test(ref))return location.assign('/track?payment=CK-'+ref.slice(3).toLowerCase())
    if(lookup(ref))location.assign('/track?order='+ref)
    else setError(true)
  }
  return <section className="find-order panel">
    <h3>Find your <em>order</em></h3>
    <p>Enter the reference from checkout. Demo orders stay in this browser for 24 hours.</p>
    <form onSubmit={find}>
      <label>Order reference<input required name="reference" placeholder="CK-…" onChange={()=>setError(false)}/></label>
      {error&&<small role="alert">No matching preview in this browser. Check the reference or start a new order.</small>}
      <button className="cta">Track order <ArrowRight size={18}/></button>
    </form>
    {recent?<a href={'/track?order='+recent.reference}>Latest order · {recent.reference} →</a>:<a href="/menu">Browse the menu →</a>}
  </section>
}

function Status({order,test=false}){
  const {reference,delivery,items=[],fee,zone}=order
  const stage=order.stage
  const [notice,setNotice]=useState('')
  const subtotal=items.reduce((sum,item)=>sum+item.price*item.count,0)
  const paid=test?order.payment_status==='paid':stage>0
  const cancelled=order.status==='cancelled'
  const steps=[
    [Landmark,paid?'Payment verified':'Verifying payment',paid?'Waiting for the kitchen to confirm your order.':test?'Waiting for Paystack to verify your test payment.':'Your demo order is in the kitchen queue. Waiting for owner confirmation.'],
    [BadgeCheck,'Order confirmed','The kitchen has accepted your order. The kitchen will start preparing it next.'],
    [CookingPot,'Preparing your food','The team is cooking and packing your order.'],
    delivery?[Bike,'Out for delivery','Your rider is on the way. Keep your phone nearby.']:[Store,'Ready for pickup','Show your order reference at the counter when you arrive.'],
    [ShoppingBag,delivery?'Delivered':'Picked up','Enjoy your food. Thanks for choosing Clutch Kitchen!']
  ]
  const [Icon,title,description]=cancelled?[ShoppingBag,'Order cancelled','Keep your reference for any questions about this order.']:steps[stage]
  async function copy(){
    try{await navigator.clipboard.writeText(reference);setNotice('Copied')}
    catch{setNotice('Select the reference above to copy it manually.')}
  }
  return <section className="checkout-grid">
    <div className="panel timeline">
      <div className="now" role="status">
        <Icon key={title} size={36}/><div><small>{test?'PAYSTACK TEST':'DEMO'} · {cancelled?'CANCELLED':'STEP '+(stage+1)+' OF 5'}</small><h3>{title}</h3><div>{description}</div></div>
      </div>
      {!cancelled&&<ol>{steps.map(([Symbol,label],i)=>
        <li key={label} aria-current={stage===i?'step':undefined} className={stage>i?'done':''}>
          <div>{stage>i?<Check size={19}/>:<Symbol size={19}/>}</div>
          {label}
        </li>)}</ol>}
      <p className="preview-guide">{test?'Status refreshes every 15 seconds.':stage===4?<a href="/menu">Order again</a>:<>Updates appear here when the owner changes this demo in the same browser. No payment was taken.</>}</p>
    </div>
    <aside className="panel receipt">
      <small>ORDER REFERENCE</small>
      <div className="bill"><b className="track-ref">{reference}</b><button aria-label="Copy reference" onClick={copy}><Copy size={17}/></button></div>
      <div role="status">{notice}</div>
      <div className="bank">{delivery?<Bike/>:<Store/>}{delivery?zone?'Delivery · '+zone:'Delivery':'Kitchen pickup'}</div>
      <div className="bill">Payment<b>{test?order.payment_status.replaceAll('_',' '):'Demo only'}</b></div>
      {!test&&<>{items.map(({name,image,details,count,price},i)=><div className="order-item" key={i}>
        <img src={image} alt=""/><div>{count} × {name}<br/><small>{details}</small></div><b>{money(count*price)}</b>
      </div>)}
      <div className="bill">Subtotal<b>{money(subtotal)}</b></div>
      <div className="bill">{delivery?'Delivery fee':'Pickup'}<b>{fee?money(fee):'Free'}</b></div></>}
      <div className="bill grand">Total<b>{money(test?Number(order.total):subtotal+fee)}</b></div>
      <a href="/track">Find another order →</a>
    </aside>
  </section>
}

export default function Tracking(){
  const ref=new URLSearchParams(location.search).get('order')
  const order=usePreviews().find(o=>o.reference===ref)
  return <TrackingFrame received={order?.stage===0}>
    {order?<Status order={order}/>:<FindOrder missing={!!ref}/>}
  </TrackingFrame>
}

function TrackingFrame({received,children}){
  return <main className="checkout tracking" id="top">
    <div className="checkout-head"><section>
      <div className="track-label">Clutch Kitchen</div>
      <h1>{received?<>Order <em>received</em></>:<>Track <em>order</em></>}</h1>
    </section></div>
    {children}
  </main>
}

export function PaymentTracking({reference,order}){
  const stage={received:0,confirmed:1,preparing:2,out_for_delivery:3,ready_for_pickup:3,completed:4,cancelled:0}[order?.status]
  return <TrackingFrame received={order?.status==='received'}>
    {stage===undefined?<section className="panel find-order">
      <h3 role="status">{order===undefined?'Checking your order…':'Status unavailable'}</h3>
      <p>We’ll check again automatically. Keep your reference and avoid repeating payment.</p>
      <div className="track-ref">{reference}</div>
      <a href="/track">Find another order →</a>
    </section>:<Status test order={{...order,reference,stage,delivery:order.type==='delivery'}}/>}
  </TrackingFrame>
}
