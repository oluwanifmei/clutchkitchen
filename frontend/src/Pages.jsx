import {useState,useEffect} from 'react'
import {api,config} from './store'
import {PaymentTracking} from './Tracking'

export function Architecture(){
  const [zoom,setZoom]=useState(false)
  return <main id="top" className="blueprint">
    <div><a href="/">← Storefront</a><button onClick={()=>setZoom(!zoom)}>{zoom?'Fit drawing':'Zoom in'}</button></div>
    <div className="drawing"><img style={{minWidth:zoom?'1200px':0}} src="/architecture.jpg" alt="Clutch Kitchen architecture. Customer and admin pages call an Express API connected to Supabase PostgreSQL, Paystack and notification services."/></div>
    <p>Target architecture · The diagram includes planned integrations.</p>
  </main>
}
export function About(){
  const info=config.profile||{}
  const whatsapp=info.public_whatsapp?.replace(/^\+/,'').replace(/^0/,'234')
  return <section id="about">
    <img src="/kitchen.jpg" loading="lazy" alt="Food being prepared at a kitchen counter"/>
    <div><div className="eyebrow">About us</div><h2>Clutch <em>Kitchen</em></h2>
    <p>{info.story||'We serve Risky Burger, grilled Shawarma, Noodles and chilled Zobo for everyday meals and gatherings. Choose your favourites, add extras and plan a spread for your guests.'}</p>
    <h3>Contact the kitchen</h3>
    <dl className="contact-list">{[['Pickup location',info.location],['Opening hours',info.opening_hours],['Delivery areas',info.service_areas]].map(([label,value])=>value&&<div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="contact-actions">
      {info.public_phone&&<a href={'tel:'+info.public_phone}>{info.public_phone}</a>}
      {info.public_email&&<a href={'mailto:'+info.public_email}>{info.public_email}</a>}
      {whatsapp&&<a href={'https://wa.me/'+whatsapp} target="_blank" rel="noreferrer">Chat on WhatsApp ↗</a>}
      {!whatsapp&&!info.public_phone&&<p>Planning a gathering? Send us your guest count and event date for a quote.</p>}
    </div>
    <a href="/catering#quote" className="cta">Request a catering quote →</a></div>
  </section>
}
export function PaymentResult({reference}){
  const [order,set]=useState()
  const [attempt,retry]=useState(0)
  const [checking,setChecking]=useState(true)
  const [error,setError]=useState(false)
  useEffect(()=>{
    let active=true
    async function check(){
      try{const data=await api('orders/'+encodeURIComponent(reference));if(active){
        set(data)
        setError(false)
        const key='ck-checkout:'+reference
        if(data.payment_status==='paid'&&sessionStorage.getItem(key)&&sessionStorage.getItem(key)===sessionStorage.getItem('ck-bag')){
          sessionStorage.removeItem(key)
          sessionStorage.removeItem('ck-bag')
          location.reload()
        }
      }}
      catch{if(active){setError(true);set(previous=>previous??null)}}
      finally{if(active)setChecking(false)}
    }
    check()
    const timer=setInterval(check,15000)
    return ()=>{active=false;clearInterval(timer)}
  },[reference,attempt])
  return <PaymentTracking sync={{checking,error,refresh:()=>{setChecking(true);retry(n=>n+1)}}} reference={reference} order={order} onUpdated={updated=>set(prev=>prev?{...prev,...updated}:prev)}/>
}
