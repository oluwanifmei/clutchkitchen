import {useEffect,useState} from 'react'
import {ArrowUpRight,History,RotateCcw,Bike,Store,ShoppingBag} from 'lucide-react'
import {accountRequest} from './Account'
import {items,money,line} from './MenuPage'
import {packages} from './CateringPage'
import {config,loadStore} from './store'
import './history.css'

function status(o){
  if(o.payment_status==='awaiting_payment'&&o.payment_expires_at&&Date.parse(o.payment_expires_at)<Date.now())return 'Expired'
  const payment={proof_uploaded:'Under review',rejected:'New receipt needed',refunded:'Refunded',refund_pending:'Refund pending',expired:'Expired',awaiting_payment:'Awaiting payment'}
  return payment[o.payment_status]||({cancelled:'Cancelled',confirmed:'Confirmed',preparing:'Preparing',out_for_delivery:'Out for delivery',ready_for_pickup:'Ready for pickup',completed:o.type==='pickup'?'Picked up':'Delivered'})[o.status]||'Received'
}

function prepare(order,cart){
  const next={...cart}
  let total=0
  for(const row of order.lines){
    const index=items.findIndex(p=>p?.id===row.id&&p.available)
    const product=items[index]
    const extras=row.selection?.extras||[]
    const choice=product?.choices.indexOf(row.selection?.choice)??-1
    if(choice<0||extras.some(x=>x.includes(':')||!Object.hasOwn(product.extras,x))){
      return {error:row.name+' or one of its options is unavailable. Choose a replacement from the menu.'}
    }
    const key=choice||extras.length?[index,choice,...extras].join(':'):String(index)
    next[key]=(next[key]||0)+row.quantity
    if(next[key]>100||Object.keys(next).length>50)return {error:'Your bag would exceed the order limit. Remove some items before trying again.'}
    total+=line(key).price*row.quantity
  }
  return {next,total}
}

export default function OrderHistory({user,cart,reorder}){
  const [orders,setOrders]=useState([])
  const [before,setBefore]=useState(null)
  const [next,setNext]=useState(null)
  const [loading,setLoading]=useState(true)
  const [attempt,retry]=useState(0)
  const [failed,setFailed]=useState(false)
  const [filter,filterBy]=useState('All')
  const [busy,setBusy]=useState(null)
  const [notice,setNotice]=useState({})
  const customer=user?.role==='customer'
  useEffect(()=>{
    if(!customer)return
    let active=true
    setLoading(true)
    setFailed(false)
    accountRequest('account/orders'+(before?'?before='+before:'')).then(data=>{
      if(!active)return
      setOrders(prev=>before?[...prev,...data.orders]:data.orders)
      setNext(data.next)
    }).catch(e=>{
      if(active){setFailed(true);if(e.message==='401')setOrders([])}
    }).finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false}
  },[customer,before,attempt])
  async function repeat(o){
    if(busy)return
    setBusy(o.id)
    try{
      await loadStore(items,packages)
      if(!config.online)throw Error()
      const plan=prepare(o,cart)
      if(plan.error){setNotice({id:o.id,text:plan.error});return}
      reorder(plan.next)
      setNotice({id:o.id,text:'Added to your bag at current prices. Review before checkout.'})
    }catch{setNotice({id:o.id,text:'Could not refresh your bag. Please try again.'})}
    finally{setBusy(null)}
  }
  const done=o=>['completed','cancelled'].includes(o.status)||status(o)==='Expired'
  const visible=orders.filter(o=>filter==='All'||(filter==='Past'?done(o):!done(o)))
  return <main className="history" id="top">
    <div className="history-hero"><section><small><History size={16}/> My account</small>
      <h1>My <em>orders</em></h1>
      <p>Track a delivery or bring back a favourite.</p>
    </section></div>
    <section className="history-body">
      {customer&&orders.length>0&&<div className="history-filter">
        {['All','Active','Past'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>filterBy(f)}>{f}</button>)}
      </div>}
      {user===undefined||customer&&loading&&!orders.length?<p role="status">Loading orders…</p>:!customer?
        <div className="history-empty"><h2>Customer sign-in required</h2>{!user&&<button onClick={()=>document.querySelector('.account-open').click()}>Sign in</button>}</div>:
        <>
          {visible.map(o=>{
            const plan=prepare(o,cart)
            const closed=done(o)
            const pickup=o.type==='pickup'
            return <div className="history-card" key={o.id}>
              <div className="history-head"><span>{pickup?<Store size={18}/>:<Bike size={18}/>}{pickup?'Pickup':o.delivery_area||'Delivery'} · {new Date(o.created_at).toLocaleDateString('en-GB',{timeZone:'Africa/Lagos',day:'numeric',month:'short',year:'numeric'})}</span><b>{status(o)}</b></div>
              {o.lines.map((row,i)=>{
                const item=items.find(p=>p?.id===row.id)
                return <div className="history-line" key={i}>
                  {item?.image?<img src={item.image} alt=""/>:<ShoppingBag/>}
                  <div><strong>{row.quantity} × {row.name}</strong><small>{[row.selection?.choice,...(row.selection?.extras||[])].filter(Boolean).join(' · ')}</small></div>
                  <b>{money(row.quantity*row.price)}</b>
                </div>
              })}
              <div className="history-total"><span>Order total{o.discount>0&&<small>{o.offer_title} · Saved {money(o.discount)}</small>}{!pickup&&<small>Includes {money(o.delivery_fee)} delivery</small>}</span><b>{money(o.total)}</b></div>
              {closed&&<p>{plan.error||('Today’s food subtotal · '+money(plan.total)+' before delivery')}</p>}
              <div className="history-actions">
                <a href={'/track?payment='+encodeURIComponent(o.reference)}>{closed?'View receipt':'Track order'} <ArrowUpRight size={16}/></a>
                {closed&&(plan.error?<a href="/menu">Browse menu</a>:<button disabled={!!busy||!config.online} onClick={()=>repeat(o)}><RotateCcw size={16}/>{busy===o.id?'Checking…':'Order again'}</button>)}
              </div>
              {notice.id===o.id&&<p role="status">{notice.text}</p>}
            </div>
          })}
          {!visible.length&&!failed&&!loading&&<div className="history-empty"><ShoppingBag/><h2>{orders.length?'No orders in this view':'Your first order starts here'}</h2><p>New bank transfer orders placed while signed in appear here.</p><a href="/menu">Explore the menu →</a></div>}
          {failed?<div role="alert">Couldn’t load orders. <button onClick={()=>retry(n=>n+1)}>Try again</button></div>:next&&<button disabled={loading} onClick={()=>setBefore(next)}>{loading?'Loading…':'Load more orders'}</button>}
        </>}
      <a className="history-lookup" href="/track">Track an earlier or guest order by reference <ArrowUpRight size={16}/></a>
    </section>
  </main>
}
