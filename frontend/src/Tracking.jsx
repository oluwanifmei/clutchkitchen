import WhatsAppDraft from './WhatsAppDraft'
import ImagePicker from './ImagePicker'
import {useState,useEffect,useRef} from 'react'
import {Landmark, BadgeCheck, CookingPot, Bike, Store, Check, ShoppingBag, ArrowRight, Copy, Clock} from 'lucide-react'
import {money,line} from './MenuPage'
import {api,config} from './store'
import {RefreshCw,MapPin,TicketCheck} from 'lucide-react'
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
  const rejected=order.payment_status==='rejected'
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
  return <div className="panel transfer payment-panel">
    <div className="flow-label"><Landmark size={17}/> Bank transfer</div>
    <h3>{rejected?'Replace your receipt':uploaded?'Checking your transfer':'Complete your payment'}</h3>
    {!rejected&&!uploaded&&order.payment_expires_at&&<p className="pay-clock"><Countdown expiresAt={order.payment_expires_at} onExpired={()=>onUpdated?.({payment_status:'expired',status:'cancelled'})}/></p>}
    {uploaded&&<p><b>Payment notice received.</b> This order will stay open while the owner verifies your transfer.</p>}
    {rejected?<p>Upload a clear screenshot of the original transfer. Do not pay again.</p>:uploaded?<p>Please don’t pay again. Keep your reference while we check the deposit.</p>:!bank?<p role="alert">Bank details unavailable. Please contact the kitchen before paying.</p>:<>
    <div className="pay-card">
    <div className="bill">Amount to transfer<b>{money(Number(order.total))}</b></div>
    {bank&&<>
      <div className="bill">Bank<b>{bank.bank_name}</b></div>
      <div className="bill pay-number">Account number<span style={{display:'flex',gap:8,alignItems:'center'}}><b>{bank.account_number}</b><button type="button" aria-label="Copy account number" onClick={()=>copy(bank.account_number,'Account number')}><Copy size={16}/></button></span></div>
      <div className="bill">Account name<b>{bank.account_name}</b></div>
    </>}
    </div>
    <p>Check the account name in your bank app and use this reference as the transfer description.</p>
    <div className="bill pay-ref">Transfer reference<span style={{display:'flex',gap:8,alignItems:'center'}}><b>{reference}</b><button type="button" aria-label="Copy reference" onClick={()=>copy(reference,'Reference')}><Copy size={16}/></button></span></div>
    </>}
    {notice&&<p role="status">{notice}</p>}
    <form onSubmit={markPaid} className="proof-form">
      <ImagePicker label="Upload payment screenshot" image={image} setImage={setImage} disabled={busy}/>
      <small>{!rejected&&'Optional. '}Crop out your balance and unrelated transactions. The kitchen will verify the transfer.</small>
      {!rejected&&!image&&<details><summary>Use a receipt link instead</summary>
        <label>Receipt link<input type="url" value={proofUrl} onChange={e=>setProofUrl(e.target.value)} placeholder="https://…"/></label>
      </details>}
      <button className="cta" disabled={busy||image===null||(rejected&&!image)}>{busy?'Sending…':image||rejected?'Send screenshot':uploaded?'Update proof / remind kitchen':'I have paid'}</button>
    </form>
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
    <TicketCheck className="ticket-mark" size={40}/><h3>Find your <em>order</em></h3>
    <p>Paste the order reference you received at checkout to see the latest update.</p>
    <form onSubmit={find}>
      <label>Order reference<input required name="reference" placeholder="CK-…" onChange={()=>setError(false)}/></label>
      {error&&<small role="alert">Check the full reference, including the CK- or DEMO- prefix.</small>}
      <button className="cta">Track order <ArrowRight size={18}/></button>
    </form>
    {recent?<a href={'/track?order='+recent.reference}>Latest order · {recent.reference} →</a>:<a href="/menu">Browse the menu →</a>}
  </section>
}

function Status({order,test=false,onUpdated,sync}){
  const {reference,delivery,items=[],fee,zone=order.delivery_area}=order
  const stage=order.stage
  const [notice,setNotice]=useState('')
  const subtotal=items.reduce((sum,item)=>sum+item.price*item.count,0)
  const isTransfer=order.provider==='bank_transfer'
  const paid=test?order.payment_status==='paid':stage>0
  const expired=order.payment_status==='expired'
  const rejected=order.payment_status==='rejected'
  const refunded=order.payment_status==='refunded'
  const pending=order.payment_status==='refund_pending'
  const cancelled=refunded||order.status==='cancelled'||expired
  const awaitingTransfer=isTransfer&&!cancelled&&['awaiting_payment','proof_uploaded','rejected'].includes(order.payment_status)
  const modeLabel=test?(isTransfer?'BANK TRANSFER':'PAYSTACK TEST'):'DEMO'
  const steps=[
    [Landmark,paid?'Payment verified':order.payment_status==='proof_uploaded'?'Checking transfer':'Awaiting payment',paid?'Waiting for the kitchen to confirm your order.':isTransfer?(order.payment_status==='proof_uploaded'?'We received your notice and will confirm once the transfer lands.':'Complete your bank transfer to start preparation.'):test?'Waiting for Paystack to verify your test payment.':'Your demo order is in the kitchen queue. Waiting for owner confirmation.'],
    [BadgeCheck,'Order confirmed','We’ve accepted your order. Next, the kitchen will start cooking.'],
    [CookingPot,'Preparing your food','The team is cooking and packing your order.'],
    delivery?[Bike,'Out for delivery','Your rider is on the way. Keep your phone nearby.']:[Store,'Ready for pickup','Show your order reference at the counter when you arrive.'],
    [ShoppingBag,delivery?'Delivered':'Picked up','Enjoy your food. Thanks for choosing Clutch Kitchen!']
  ]
  const [Icon,title,description]=refunded?[Landmark,'Full refund recorded','The kitchen recorded a refund of '+money(order.total)+'. Check your account and contact us if it has not arrived.']:
    pending?[Landmark,'Refund pending','Your order was cancelled. The kitchen still needs to return '+money(order.total)+'.']:
    rejected?[Landmark,'New receipt needed','We could not verify the transfer. Please do not pay again.']:
    cancelled?[ShoppingBag,expired?'Payment expired':'Order cancelled',expired?'This unpaid order expired after 30 minutes. Please place a new order when ready.':'Do not pay for this order. If you already paid, contact the kitchen with your receipt.']:steps[stage]
  async function copy(){
    try{await navigator.clipboard.writeText(reference);setNotice('Copied')}
    catch{setNotice('Select the reference above to copy it manually.')}
  }
  const showProgressFirst=rejected||!awaitingTransfer||order.payment_status==='proof_uploaded'
  const pickupLocation=!delivery&&stage===3&&!cancelled&&config.profile.location
  const timeline=(<div className="panel timeline" data-finished={stage===4||cancelled}>
        <div className="now" role="status">
          <span className="stage-mark" key={title}><Icon size={34}/></span><div><small>{modeLabel} · {refunded?'REFUNDED':rejected?'ACTION REQUIRED':cancelled?(expired?'EXPIRED':'CANCELLED'):'STEP '+(stage+1)+' OF 5'}</small><h3 key={title}>{title}</h3><div>{description}</div></div>
        </div>
        {(rejected||cancelled)&&<div className="resolution-info">
          {order.cancellation_reason&&<p><b>Cancellation reason</b> {order.cancellation_reason}</p>}
          {rejected&&<p><b>Kitchen note</b> {order.rejection_reason}</p>}
          {refunded&&<p><b>Refund reason</b> {order.refund_reason} · {new Date(order.refunded_at).toLocaleDateString('en-GB')}</p>}
        </div>}
        {pickupLocation&&<div className="collection-point"><MapPin size={19}/><span><b>Pickup location</b>{pickupLocation}</span></div>}
        {!cancelled&&!rejected&&<div className="progress-title"><h3>Order <em>progress</em></h3><span>{stage+1} / 5</span></div>}
        {!cancelled&&!rejected&&<ol aria-label="Order progress">{steps.map(([Symbol,label],i)=>
          <li key={label} aria-current={stage===i?'step':undefined} className={stage>i?'done':''}>
            <div>{stage>i?<Check size={19}/>:<Symbol size={19}/>}</div>
            <span>{label}</span>
            {stage===i&&<small>{stage===4?'Complete':'Current'}</small>}
          </li>)}</ol>}
        {!pending&&(cancelled||stage===4)?<a href="/menu" className="cta reorder">Order again <ArrowRight size={17}/></a>:test?
          <div className="sync-row"><span role="status">{sync.error?'Update failed. Showing the last known status.':sync.checking?'Checking for updates…':'Updates every 15 seconds'}</span>
            <button type="button" disabled={sync.checking} onClick={sync.refresh}><RefreshCw size={15}/>Refresh</button>
          </div>:<p className="preview-guide">This demo updates in this browser only. No payment was taken.</p>}
        {!cancelled&&stage===4&&<div className="taste-invite"><strong>Thank you for choosing us! ❤️</strong><div>Had a chance to taste it yet? We’d love to hear how it went.</div><FeedbackButton label="Rate your meal" dish={order.lines?.[0]?.name} orderReference={test?reference:''}/></div>}
      </div>)
  return <section className={'checkout-grid journey '+(showProgressFirst?'progress-first':'')}>
    <div>
      {showProgressFirst&&timeline}
      {order.lines?.length>0&&<section className="panel order-lines">
        <h3>Your <em>order</em></h3>
        {order.lines.map(({name,count,price,options},i)=><div className="bill" key={i}>
          <span>{count} × {name}<small>{[options?.choice,...(options?.extras||[])].filter(Boolean).join(' · ')}</small></span>
          <b>{money(count*price)}</b>
        </div>)}
        {order.discount>0&&<div className="bill">{order.offer_title}<b>−{money(order.discount)}</b></div>}
        <div className="bill">{delivery?'Delivery fee':'Pickup'}<b>{delivery?money(Number(order.delivery_fee)):'Free'}</b></div>
        <div className="bill grand">Total<b>{money(Number(order.total))}</b></div>
      </section>}
      {awaitingTransfer&&<TransferInstructions reference={reference} order={order} onUpdated={onUpdated}/>}
      {!showProgressFirst&&timeline}
    </div>
    <aside className="panel receipt">
      <small>ORDER REFERENCE</small>
      <div className="bill"><b className="track-ref">{reference}</b><button aria-label="Copy reference" onClick={copy}><Copy size={17}/></button></div>
      <div role="status">{notice}</div>
      <div className="bank">{delivery?<Bike/>:<Store/>}{delivery?zone?'Delivery · '+zone:'Delivery':'Kitchen pickup'}</div>
      <div className="policy-notice">Need help? <a href="/policies#cancellation" target="_blank" rel="noopener">Cancellations</a> · <a href="/policies#refunds" target="_blank" rel="noopener">Refunds</a></div>
      <div className="bill">Payment<b>{test?rejected?'New receipt needed':paid?'Verified':order.payment_status==='proof_uploaded'?'Under review':order.payment_status.replaceAll('_',' '):'Demo only'}</b></div>
      {!test&&<>{items.map(({name,image,details,count,price},i)=><div className="order-item" key={i}>
        <img src={image} alt=""/><div>{count} × {name}<br/><small>{details}</small></div><b>{money(count*price)}</b>
      </div>)}
      <div className="bill">Subtotal<b>{money(subtotal)}</b></div>
      {order.discount>0&&<div className="bill">{order.offer_title}<b>−{money(order.discount)}</b></div>}
      <div className="bill">{delivery?'Delivery fee':'Pickup'}<b>{fee?money(fee):'Free'}</b></div></>}
      <div className="bill grand">Total<b>{money(test?Number(order.total):subtotal+fee)}</b></div>
      {isTransfer&&<WhatsAppDraft phone={config.profile.public_whatsapp} text={'Hello Clutch Kitchen, '+(order.payment_status==='proof_uploaded'?'I submitted a transfer notice for ':'I have a question about ')+reference+'. Could you check the status?'}>Message kitchen on WhatsApp</WhatsAppDraft>}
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

export function PaymentTracking({reference,order,onUpdated,sync}){
  const stage={received:0,confirmed:1,preparing:2,out_for_delivery:3,ready_for_pickup:3,completed:4,cancelled:0}[order?.status]
  return <TrackingFrame received={order?.status==='received'}>
    {stage===undefined?<section className="panel find-order">
      <h3 role="status">{order===undefined?'Checking your order…':'Status unavailable'}</h3>
      <p>We’ll check again automatically. Keep your reference and avoid repeating payment.</p>
      {sync.error&&<button className="cta" onClick={sync.refresh} disabled={sync.checking}>Try again</button>}
      <div className="track-ref">{reference}</div>
      <a href="/track">Find another order →</a>
    </section>:<Status test sync={sync} order={{...order,reference,stage,delivery:order.type==='delivery'}} onUpdated={onUpdated}/>}
  </TrackingFrame>
}
