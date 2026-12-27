import {randomUUID} from 'node:crypto'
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

const address=value=>typeof value==='string'&&value.length<=254&&/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value)
export function emailConfigured(){
  return Boolean(process.env.RESEND_API_KEY?.trim()&&address(process.env.EMAIL_FROM?.trim()))
}

export function storefrontLink(path){
  try{
    const site=new URL(process.env.FRONTEND_URL)
    return site.protocol==='https:'?site.origin+path:''
  }catch{return ''}
}

function escapeHtml(value){
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
}
function template(subject,text,action){
  const link=action&&storefrontLink(action.path)
  const message=link&&text.endsWith(link)?text.slice(0,-link.length).replace(/Track this order privately: $/,'').trim():text
  return `<div style="background:#fff9eb;padding:24px 10px;font:16px/1.6 Arial,sans-serif;color:#063f40">
    <div style="max-width:520px;margin:auto;background:white;border-radius:18px;overflow:hidden">
      <div style="background:#005958;color:white;padding:20px 24px;border-bottom:4px solid #ffbf09;font:bold 22px Arial">CLUTCH <i style="color:#ffca31">Kitchen</i></div>
      <div style="padding:24px;overflow-wrap:anywhere"><h1 style="font:28px Georgia;margin:0 0 16px">${escapeHtml(subject.replace(/^Clutch Kitchen · /,''))}</h1>
      ${escapeHtml(message).replaceAll('\n','<br>')}
      ${link?`<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#ffca31;color:#003e3e;text-decoration:none;border-radius:25px;font-weight:bold">${escapeHtml(action.label)}</a></p>`:''}
      <p style="font-size:13px;color:#466564;border-top:1px solid #d4e5df;padding-top:16px">Clutch Kitchen · Ibadan, Nigeria</p></div>
    </div></div>`
}

export async function sendEmail({to,subject,text,key=randomUUID(),html,action}){
  if(!emailConfigured()||!address(to))return {sent:false,reason:'not_configured'}
  const reply=process.env.EMAIL_REPLY_TO?.trim()
  const title=subject.replace(/[\r\n]+/g,' ').slice(0,240)
  const body=JSON.stringify({from:'Clutch Kitchen <'+process.env.EMAIL_FROM.trim()+'>',to:[to],
    reply_to:address(reply)?reply:undefined,subject:title,text,html:html||template(title,text,action)})
  for(let attempt=0;attempt<2;attempt++){
    try{
      const res=await fetch('https://api.resend.com/emails',{
        method:'POST',headers:{'Idempotency-Key':key,Authorization:'Bearer '+process.env.RESEND_API_KEY.trim(),'Content-Type':'application/json'},
        body,signal:AbortSignal.timeout(8000),redirect:'error'
      })
      if(res.ok)return {sent:true,status:res.status}
      if(attempt||res.status<500){
        console.warn('Resend declined email',res.status)
        return {sent:false,status:res.status}
      }
    }catch{
      if(attempt){
        console.warn('Resend unavailable')
        return {sent:false,reason:'network_error'}
      }
    }
    await new Promise(resolve=>setTimeout(resolve,1000))
  }
}

export async function notifyOwner(subject,text){
  const contacts=await readAlertContacts().catch(()=>({ownerEmail:'',ownerWhatsapp:''}))
  const dashboard=storefrontLink('/admin')
  if(dashboard)text+='\n\n'+dashboard
  const email=contacts.ownerEmail?await sendEmail({to:contacts.ownerEmail,subject,text,action:{label:'Open dashboard',path:'/admin'}}):{sent:false,reason:'no_owner_email'}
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
  return sendEmail({to:order.email,subject:'Clutch Kitchen · '+label,text,action:{label:'Track my order',path:'/track?payment='+encodeURIComponent(reference)},key:reference+'-'+order.status+(order.status==='rejected'?'-'+order.proof_version:'')})
}
