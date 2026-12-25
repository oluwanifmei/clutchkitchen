import ImagePicker from './ImagePicker'
import {useState,useEffect,useRef} from 'react'
import {Landmark, BadgeCheck, CookingPot, Bike, Store, Check, ShoppingBag, ArrowRight, Copy, Clock} from 'lucide-react'
import {money,line} from './MenuPage'
import {api} from './store'
import FeedbackButton from './FeedbackForm'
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

function Countdown({expiresAt,onExpired}){
  const [remaining,setRemaining]=useState(()=>Math.max(0,new Date(expiresAt).getTime()-Date.now()))
  const expiredRef=useRef(false)
  useEffect(()=>{
    const tick=()=>{
      const left=Math.max(0,new Date(expiresAt).getTime()-Date.now())
      setRemaining(left)
      if(left<=0&&!expiredRef.current){expiredRef.current=true;onExpired?.()}
    }
    tick()
    const timer=setInterval(tick,1000)
    return ()=>clearInterval(timer)
  },[expiresAt])
  if(remaining<=0)return <span role="status">Reservation window expired</span>
  const totalSec=Math.floor(remaining/1000)
  const mins=String(Math.floor(totalSec/60)).padStart(2,'0')
  const secs=String(totalSec%60).padStart(2,'0')
  return <span aria-live="off"><Clock size={15} style={{display:'inline',verticalAlign:'-2px',marginRight:4}}/>Time left: <b>{mins}:{secs}</b></span>
}

function TransferInstructions({reference,order,onUpdated}){
  const [image,setImage]=useState('')
  const [proofUrl,setProofUrl]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const bank=order.bank
  const uploaded=order.payment_status==='proof_uploaded'
  async function copy(text,label){
    try{await navigator.clipboard.writeText(text);setNotice(label+' copied')}
    catch{setNotice('Select and copy manually.')}
  }
  async function markPaid(e){
    e.preventDefault()
    setBusy(true)
    setNotice('')
    try{
      const updated=await api('orders/'+encodeURIComponent(reference)+(image?'/proof-upload':'/proof'),{
        signal:AbortSignal.timeout(45000),
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(image?{image}:{proof_url:proofUrl.trim()})
      })
      setImage('')
      setProofUrl('')
      onUpdated?.(updated)
      setNotice('Thanks! The kitchen will verify your transfer and confirm your order.')
    }catch(err){
      setNotice(err.message==='409'?'This order is no longer accepting proof. Refresh to check its status.':'Could not send your payment notice. Check the file or link and try again.')
    }finally{setBusy(false)}
  }
  return <div className="panel transfer" style={{marginBottom:'1.2rem'}}>
    <Landmark size={30}/>
    <h3>{uploaded?'Transfer marked as sent':'Complete your bank transfer'}</h3>
    {!uploaded&&order.payment_expires_at&&<p><Countdown expiresAt={order.payment_expires_at} onExpired={()=>onUpdated?.({payment_status:'expired',status:'cancelled'})}/></p>}
    {uploaded&&<p><b>Payment notice received.</b> This order will stay open while the owner verifies your transfer.</p>}
    {uploaded?<p>Please don’t pay again. Keep your reference while we check the deposit.</p>:!bank?<p role="alert">Bank details unavailable. Please contact the kitchen before paying.</p>:<>
    <p>Check the account name in your bank app. Transfer the exact amount and use your order reference as the description.</p>
    <div className="bill">Amount to transfer<b>{money(Number(order.total))}</b></div>
    {bank&&<>
      <div className="bill">Bank<b>{bank.bank_name}</b></div>
      <div className="bill">Account number<span style={{display:'flex',gap:8,alignItems:'center'}}><b>{bank.account_number}</b><button type="button" aria-label="Copy account number" onClick={()=>copy(bank.account_number,'Account number')}><Copy size={16}/></button></span></div>
      <div className="bill">Account name<b>{bank.account_name}</b></div>
    </>}
    <div className="bill">Transfer reference<span style={{display:'flex',gap:8,alignItems:'center'}}><b>{reference}</b><button type="button" aria-label="Copy reference" onClick={()=>copy(reference,'Reference')}><Copy size={16}/></button></span></div>
    </>}
    <form onSubmit={markPaid} className="proof-form">
      <ImagePicker label="Upload payment screenshot" image={image} setImage={setImage} disabled={busy}/>
      <small>Optional. Crop out your balance and unrelated transactions. The kitchen will verify the transfer.</small>
      {!image&&<details><summary>Use a receipt link instead</summary>
        <label>Receipt link<input type="url" value={proofUrl} onChange={e=>setProofUrl(e.target.value)} placeholder="https://…"/></label>
      </details>}
      <button className="cta" disabled={busy||image===null}>{busy?'Sending…':image?'Send screenshot':uploaded?'Update proof / remind kitchen':'I have paid'}</button>
    </form>
    {notice&&<p role="status">{notice}</p>}
  </div>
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
    <p>Enter the reference from checkout (e.g. <b>CK-…</b> or <b>DEMO-…</b>).</p>
    <form onSubmit={find}>
      <label>Order reference<input required name="reference" placeholder="CK-…" onChange={()=>setError(false)}/></label>
      {error&&<small role="alert">No matching preview in this browser. Check the reference or start a new order.</small>}
      <button className="cta">Track order <ArrowRight size={18}/></button>
    </form>
    {recent?<a href={'/track?order='+recent.reference}>Latest order · {recent.reference} →</a>:<a href="/menu">Browse the menu →</a>}
  </section>
}

function Status({order,test=false,onUpdated}){
  const {reference,delivery,items=[],fee,zone}=order
  const stage=order.stage
  const [notice,setNotice]=useState('')
  const subtotal=items.reduce((sum,item)=>sum+item.price*item.count,0)
  const isTransfer=order.provider==='bank_transfer'
  const paid=test?order.payment_status==='paid':stage>0
  const expired=order.payment_status==='expired'
  const cancelled=order.status==='cancelled'||expired
  const awaitingTransfer=isTransfer&&!cancelled&&['awaiting_payment','proof_uploaded'].includes(order.payment_status)
  const modeLabel=test?(isTransfer?'BANK TRANSFER':'PAYSTACK TEST'):'DEMO'
  const steps=[
    [Landmark,paid?'Payment verified':order.payment_status==='proof_uploaded'?'Checking transfer':'Awaiting payment',paid?'Waiting for the kitchen to confirm your order.':isTransfer?(order.payment_status==='proof_uploaded'?'We received your notice and will confirm once the transfer lands.':'Complete your bank transfer to start preparation.'):test?'Waiting for Paystack to verify your test payment.':'Your demo order is in the kitchen queue. Waiting for owner confirmation.'],
    [BadgeCheck,'Order confirmed','The kitchen has accepted your order. The kitchen will start preparing it next.'],
    [CookingPot,'Preparing your food','The team is cooking and packing your order.'],
    delivery?[Bike,'Out for delivery','Your rider is on the way. Keep your phone nearby.']:[Store,'Ready for pickup','Show your order reference at the counter when you arrive.'],
    [ShoppingBag,delivery?'Delivered':'Picked up','Enjoy your food. Thanks for choosing Clutch Kitchen!']
  ]
  const [Icon,title,description]=cancelled?[ShoppingBag,expired?'Payment expired':'Order cancelled',expired?'This unpaid order expired after 30 minutes. Please place a new order when ready.':'Keep your reference for any questions about this order.']:steps[stage]
  async function copy(){
    try{await navigator.clipboard.writeText(reference);setNotice('Copied')}
    catch{setNotice('Select the reference above to copy it manually.')}
  }
  return <section className="checkout-grid">
    <div>
      {order.lines?.length>0&&<section className="panel order-lines">
        <h3>Your order</h3>
        {order.lines.map(({name,count,price,options},i)=><div className="bill" key={i}>
          <span>{count} × {name}<small>{[options?.choice,...(options?.extras||[])].filter(Boolean).join(' · ')}</small></span>
          <b>{money(count*price)}</b>
        </div>)}
        <div className="bill">{delivery?'Delivery fee':'Pickup'}<b>{delivery?money(Number(order.delivery_fee)):'Free'}</b></div>
        <div className="bill grand">Total<b>{money(Number(order.total))}</b></div>
      </section>}
      {awaitingTransfer&&<TransferInstructions reference={reference} order={order} onUpdated={onUpdated}/>}
      <div className="panel timeline">
        <div className="now" role="status">
          <Icon key={title} size={36}/><div><small>{modeLabel} · {cancelled?(expired?'EXPIRED':'CANCELLED'):'STEP '+(stage+1)+' OF 5'}</small><h3>{title}</h3><div>{description}</div></div>
        </div>
        {!cancelled&&<ol>{steps.map(([Symbol,label],i)=>
          <li key={label} aria-current={stage===i?'step':undefined} className={stage>i?'done':''}>
            <div>{stage>i?<Check size={19}/>:<Symbol size={19}/>}</div>
            {label}
          </li>)}</ol>}
        <p className="preview-guide">{expired?<a href="/menu" className="cta">Order again from menu <ArrowRight size={17}/></a>:test?'Status refreshes every 15 seconds.':stage===4?<a href="/menu">Order again</a>:<>Updates appear here when the owner changes this demo in the same browser. No payment was taken.</>}</p>
        {stage===4&&<div style={{marginTop:14}}><FeedbackButton label="How was your bite? Leave a review" orderReference={reference}/></div>}
      </div>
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

export function PaymentTracking({reference,order,onUpdated}){
  const stage={received:0,confirmed:1,preparing:2,out_for_delivery:3,ready_for_pickup:3,completed:4,cancelled:0}[order?.status]
  return <TrackingFrame received={order?.status==='received'}>
    {stage===undefined?<section className="panel find-order">
      <h3 role="status">{order===undefined?'Checking your order…':'Status unavailable'}</h3>
      <p>We’ll check again automatically. Keep your reference and avoid repeating payment.</p>
      <div className="track-ref">{reference}</div>
      <a href="/track">Find another order →</a>
    </section>:<Status test order={{...order,reference,stage,delivery:order.type==='delivery'}} onUpdated={onUpdated}/>}
  </TrackingFrame>
}
