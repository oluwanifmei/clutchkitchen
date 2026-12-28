import {useEffect,useRef,useState} from 'react'
import {BellRing,Volume2,VolumeX,ArrowUpRight} from 'lucide-react'
import './order-bell.css'
import DeviceAlerts from './DeviceAlerts'

// A pair of short kitchen bell strikes with a softer metallic overtone.
function ring(ctx){
  for(const delay of [0,.29]){
    const start=ctx.currentTime+delay
    for(const [hz,level] of [[880,.16],[1790,.035]]){
      const tone=ctx.createOscillator(),gain=ctx.createGain()
      tone.frequency.value=hz
      gain.gain.setValueAtTime(0,start)
      gain.gain.linearRampToValueAtTime(level,start+.008)
      gain.gain.exponentialRampToValueAtTime(.0001,start+.85)
      tone.connect(gain).connect(ctx.destination)
      tone.start(start)
      tone.stop(start+.9)
    }
  }
}

export default function OrderBell({orders,view}){
  const audio=useRef(null)
  const seen=useRef(new Set(orders.map(o=>o.id)))
  const [sound,setSound]=useState(false)
  const [failed,setFailed]=useState(false)
  const [pending,setPending]=useState([])
  const [arrival,setArrival]=useState(0)
  function silence(){
    const ctx=audio.current
    audio.current=null
    if(ctx){ctx.onstatechange=null;ctx.close().catch(()=>{})}
  }
  useEffect(()=>silence,[])
  async function enable(){
    try{
      const ctx=audio.current??=new (window.AudioContext||window.webkitAudioContext)()
      ctx.onstatechange=()=>setSound(ctx.state==='running')
      await ctx.resume()
      if(ctx!==audio.current)return
      if(ctx.state!=='running')throw Error()
      ring(ctx)
      setFailed(false)
      setSound(true)
    }catch{silence();setSound(false);setFailed(true)}
  }
  useEffect(()=>{
    const active=orders.filter(o=>o.step===0&&!['expired','refunded'].includes(o.payment_status))
    const fresh=active.filter(o=>!seen.current.has(o.id))
    orders.forEach(o=>seen.current.add(o.id))
    setPending(old=>[...fresh,...old.filter(o=>active.some(a=>a.id===o.id))])
    if(fresh.length)setArrival(n=>n+1)
  },[orders])
  const count=pending.length
  useEffect(()=>{
    if(!count)return
    const title=document.title
    document.title='('+count+') New order'+(count===1?'':'s')+' · Clutch Kitchen'
    return ()=>{document.title=title}
  },[count])
  useEffect(()=>{
    if(!arrival||!count||!sound)return
    const play=()=>{if(audio.current?.state==='running')ring(audio.current)}
    play()
    const timers=[12000,24000].map(ms=>setTimeout(play,ms))
    return ()=>timers.forEach(clearTimeout)
  },[arrival,sound,count>0])
  return <>
    <div className="ck-bell">
      <div><strong>Order alerts</strong><span>{failed?'Sound unavailable. Try again or use visual alerts.':sound?'Sound on · Keep this dashboard open':'Visual alerts on · Enable sound for this tab'}</span></div>
      <button type="button" onClick={enable}><Volume2 size={17}/>{sound?'Test sound':'Enable sound'}</button>
      {sound&&<button type="button" onClick={()=>{silence();setSound(false)}}><VolumeX size={17}/>Mute</button>}
      <DeviceAlerts/>
    </div>
    {count>0&&<div className="ck-arrival" role="alert" key={arrival}>
      <BellRing size={24}/>
      <div><strong>{count===1?'New order received':count+' new orders'}</strong>
        <span>{count===1?(pending[0].pickup?'Pickup':'Delivery')+' · ₦'+Number(pending[0].amount).toLocaleString('en-NG'):'Waiting in Orders'}</span>
      </div>
      <button onClick={()=>{setPending([]);view()}}>View orders <ArrowUpRight size={16}/></button>
      <button onClick={()=>setPending([])}>Dismiss</button>
    </div>}
  </>
}
