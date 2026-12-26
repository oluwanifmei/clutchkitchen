import nodemailer from 'nodemailer'
import {database} from './db.js'

const cleanDigits=raw=>String(raw||'').replace(/\D/g,'').replace(/^0/,'234')

export function whatsappLink(phone,message){
  const digits=cleanDigits(phone)
  if(digits.length<10||digits.length>15)return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(String(message||'').trim())}`
}

export async function readAlertContacts(client=database()){
  const {rows}=await client.query(
    "select key,value from settings where key in ('owner_email','owner_whatsapp','public_whatsapp')"
  )
  const map=Object.fromEntries(rows.map(r=>[r.key,(r.value||'').trim()]))
  return {
    ownerEmail:map.owner_email||process.env.OWNER_ALERT_EMAIL||process.env.OWNER_EMAIL||'',
    ownerWhatsapp:map.owner_whatsapp||process.env.OWNER_WHATSAPP||map.public_whatsapp||''
  }
}

function gmailReady(){
  return /^[a-z0-9.]+@gmail\.com$/i.test(process.env.GMAIL_USER||'')&&
    /^[a-z]{16}$/i.test((process.env.GMAIL_APP_PASSWORD||'').replace(/\s/g,''))
}

export function gmailTransport(){
  if(!gmailReady())throw Error('Missing Gmail configuration')
  return nodemailer.createTransport({
    host:'smtp.gmail.com',port:465,secure:true,
    connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,
    disableFileAccess:true,disableUrlAccess:true,
    auth:{user:process.env.GMAIL_USER,pass:process.env.GMAIL_APP_PASSWORD.replace(/\s/g,'')}
  })
}

export function emailConfigured(){
  if(gmailReady())return true
  return Boolean(process.env.RESEND_API_KEY?.trim()&&process.env.EMAIL_FROM?.trim())
}

export function storefrontLink(path){
  try{
    const site=new URL(process.env.FRONTEND_URL)
    return site.protocol==='https:'?site.origin+path:''
  }catch{return ''}
}

export async function sendEmail({to,subject,text,key,html}){
  const apiKey=process.env.RESEND_API_KEY
  const from=process.env.EMAIL_FROM
  if(!emailConfigured()||!to||!/^\S+@\S+\.\S+$/.test(to))return {sent:false,reason:'not_configured'}
  try{
    if(gmailReady()){
      const result=await gmailTransport().sendMail({
        from:{name:'Clutch Kitchen',address:process.env.GMAIL_USER},
        to:{address:to,name:''},subject:subject.replace(/[\r\n]+/g,' ').slice(0,240),text,html
      })
      return {sent:result.accepted.length===1}
    }
    const res=await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{...(key?{'Idempotency-Key':key}:{}),Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
      body:JSON.stringify({from:from.includes('<')?from:'Clutch Kitchen <'+from.trim()+'>',to:[to],subject:subject.replace(/[\r\n]+/g,' ').slice(0,240),text,html}),
      signal:AbortSignal.timeout(8000)
    })
    if(!res.ok)console.warn('Email request rejected',res.status)
    return {sent:res.ok,status:res.status}
  }catch{
    console.warn('Email provider unavailable')
    return {sent:false,reason:'network_error'}
  }
}

export async function notifyOwner(subject,text){
  const contacts=await readAlertContacts().catch(()=>({ownerEmail:'',ownerWhatsapp:''}))
  const dashboard=storefrontLink('/admin')
  if(dashboard)text+='\n\n'+dashboard
  const email=contacts.ownerEmail?await sendEmail({to:contacts.ownerEmail,subject,text}):{sent:false,reason:'no_owner_email'}
  return {email,whatsappUrl:whatsappLink(contacts.ownerWhatsapp,text)}
}

export function newOrderMessage({reference,customer,phone,delivery,zone,total,provider}){
  const method=provider==='bank_transfer'?'Bank transfer (awaiting check)':'Paystack test'
  return `Hey Clutch Kitchen! A fresh order just came in.\n\nReference: ${reference}\nGuest: ${customer} (${phone})\nHandoff: ${delivery?`Delivery — ${zone}`:'Pickup'}\nTotal: ₦${Number(total).toLocaleString('en-NG')}\nPayment: ${method}\n\nOpen Admin → Orders to keep an eye on it.`
}

export function proofUploadedMessage({reference,proofUrl}){
  return `Heads up! The customer for ${reference} just tapped "I have paid".\n${proofUrl?`Proof link: ${proofUrl}\n`:''}Please check your bank app, then hit Confirm payment in Admin → Orders so the kitchen can start cooking.`
}

export function paymentConfirmedCustomerMessage({reference,total,delivery}){
  return `Good news — we've confirmed your payment for order ${reference} (₦${Number(total).toLocaleString('en-NG')}).\n\nOur kitchen is getting your food ready right now. ${delivery?'We’ll send it out as soon as it’s hot and packed!':'We’ll let you know as soon as it’s ready for pickup.'}\n\nThanks for choosing Clutch Kitchen!`
}

export function newCateringMessage({reference,name,phone,eventType,date,guests,location}){
  return `New event enquiry just landed!\n\nReference: ${reference}\nFrom: ${name} (${phone})\nEvent: ${eventType} · ${guests} guests\nDate: ${date}\nVenue: ${location}\n\nOpen Admin → Catering to review the request.`
}

export function newFeedbackMessage({customerName,rating,topic,message,orderReference}){
  const stars='★'.repeat(rating)+'☆'.repeat(5-rating)
  return `A guest just left feedback for Clutch Kitchen!\n\nFrom: ${customerName}${orderReference?` (Order ${orderReference})`:''}\nRating: ${stars} (${rating}/5)\nAbout: ${topic}\n\n"${message}"\n\nOpen Admin → Reviews to reply warmly or approve it for the homepage.`
}

export function orderEmail(order,reference,summary=''){
  const labels={cancelled:'Order cancelled',rejected:'New receipt needed',refund_pending:'Order cancelled · refund pending',refunded:'Full refund recorded',received:'Order received',confirmed:'Payment verified',preparing:'Preparing your food',
    ready_for_pickup:'Ready for pickup',out_for_delivery:'Out for delivery',completed:order.type==='pickup'?'Picked up':'Delivered'}
  const label=labels[order.status]
  if(!label||!order.email)return Promise.resolve({sent:false,reason:'no_recipient'})
  const detail={
    rejected:'Please upload a corrected payment screenshot on your tracking page. Do not pay again.',
    cancelled:'Your order has been cancelled. If you already transferred money, contact the kitchen with your receipt.',
    refund_pending:'Your order has been cancelled. The kitchen still needs to return your payment.',
    refunded:'The kitchen has recorded your full refund. Check your bank and contact us if it has not arrived.',
    received:'Payment is pending. Follow the bank transfer instructions on your tracking page. If you already paid, do not transfer again.',
    confirmed:'Your payment is confirmed. The kitchen has accepted your order.',
    preparing:'The team is preparing and packing your order.',
    ready_for_pickup:'Show your reference at the kitchen when you arrive.',
    out_for_delivery:'Your order is on the way. Please keep your phone nearby.',
    completed:'Thank you for choosing Clutch Kitchen!'
  }
  const link=storefrontLink('/track?payment='+encodeURIComponent(reference))
  const text=[label,reference,order.provider==='paystack_test'?'Test payment only.':'',detail[order.status],summary,
    (order.type==='pickup'?'Pickup':'Delivery')+' · Total ₦'+Number(order.total).toLocaleString('en-NG'),
    link?'Track this order privately: '+link:'Keep this reference to track your order on the Clutch Kitchen website.'].filter(Boolean).join('\n\n')
  return sendEmail({to:order.email,subject:'Clutch Kitchen · '+label,text,key:reference+'-'+order.status+(order.status==='rejected'?'-'+order.proof_version:'')})
}
