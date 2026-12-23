import {useEffect,useState} from 'react'
import {ArrowRight, Bike, Store} from 'lucide-react'
import {money} from './MenuPage'
import './preview.css'

// Browser-only walkthrough. Never store contact details, addresses or payment data.
const prefix='ck-preview:'
const life=24*60*60*1000
export function findPreview(reference){
  if(!/^DEMO-[A-F0-9]{8}$/.test(reference))return null
  try{
    const key=prefix+reference
    const order=JSON.parse(localStorage.getItem(key))
    if(!order)return null
    if(Date.now()-order.created>=life){localStorage.removeItem(key);return null}
    return order.reference===reference&&Array.isArray(order.items)&&Number.isInteger(order.stage)&&order.stage>=0&&order.stage<=4?order:null
  }catch{return null}
}
function write(order){
  localStorage.setItem(prefix+order.reference,JSON.stringify(order))
  window.dispatchEvent(new Event('ck-preview-change'))
}
export function placePreview(order){
  write({...order,created:Date.now()})
  sessionStorage.setItem('ck-latest',order.reference)
  sessionStorage.removeItem('ck-bag')
  location.replace('/track?order='+order.reference)
}
function readOrders(){
  try{
    return Object.keys(localStorage).filter(k=>k.startsWith(prefix))
      .map(k=>findPreview(k.slice(prefix.length))).filter(Boolean).sort((a,b)=>b.created-a.created)
  }catch{return []}
}
export function usePreviews(){
  const [orders,set]=useState(readOrders)
  useEffect(()=>{
    const sync=()=>set(readOrders())
    const events=['storage','ck-preview-change','pageshow','focus']
    events.forEach(e=>window.addEventListener(e,sync))
    const timer=setInterval(sync,60000)
    return ()=>{clearInterval(timer);events.forEach(e=>window.removeEventListener(e,sync))}
  },[])
  return orders
}
export function PreviewInbox({orders}){
  const [error,setError]=useState('')
  function advance(order){
    const latest=findPreview(order.reference)
    if(!latest||latest.stage!==order.stage||latest.stage>=4)return
    try{write({...latest,stage:latest.stage+1})}
    catch{setError('Could not update this preview. Check browser storage.')}
  }
  return <div className="preview-inbox box">
    <h2>Order walkthrough</h2>
    <div className="ad-note">This browser only · No payments or sales recorded. Use the customer tab to see each update.</div>
    {orders.map(o=>{
      const stages=['Payment reported','Confirmed','Preparing',o.delivery?'Out for delivery':'Ready for pickup',o.delivery?'Delivered':'Picked up']
      const actions=['Confirm demo payment','Start preparing',o.delivery?'Send for delivery':'Ready for pickup',o.delivery?'Mark delivered':'Mark picked up']
      const total=o.items.reduce((n,item)=>n+item.price*item.count,o.fee)
      return <div className="preview-row" key={o.reference}>
        <div className="preview-heading">{o.delivery?<Bike/>:<Store/>}<b>{o.reference}</b><span>{stages[o.stage]}</span></div>
        {o.items.map((item,i)=><div className="preview-line" key={i}>
          <div>{item.count} × {item.name}<small>{item.details}</small></div><b>{money(item.count*item.price)}</b>
        </div>)}
        <div className="preview-line">{o.delivery?o.zone+' delivery · '+money(o.fee):'Free pickup'}<b>Total {money(total)}</b></div>
        {o.stage<4?<button onClick={()=>advance(o)}>{actions[o.stage]} <ArrowRight size={16}/></button>:
          <button onClick={()=>{localStorage.removeItem(prefix+o.reference);window.dispatchEvent(new Event('ck-preview-change'))}}>Clear completed preview</button>}
      </div>
    })}
    {error&&<p role="alert">{error}</p>}
  </div>
}
