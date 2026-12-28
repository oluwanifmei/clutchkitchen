import {rates,areas} from './delivery.js'
import {storeMedia} from './media.js'
import {production} from './production.js'
import {calculateOffer} from './offers.js'
import {readKitchen} from './kitchen.js'
import {session} from './accounts.js'
import {createHash,createHmac,timingSafeEqual,randomUUID} from 'node:crypto'
import {database} from './db.js'
import {expireUnpaidOrders} from './expiry.js'
import {pushOrder} from './push.js'
import {notifyOwner,newOrderMessage,proofUploadedMessage,orderEmail} from './notify.js'
import {validateImageDataUrl} from './uploads.js'

const env=process.env
export const DELIVERY_FEES=new Map([['Zone A',800],['Zone B',1500],['Zone C',2200]])
export const TRANSFER_EXPIRY_MINUTES=30
export const ready=()=>Boolean(!production()&&env.PAYSTACK_SECRET_KEY?.startsWith('sk_test_')&&env.DATABASE_URL)
const validRef=ref=>/^CK-[a-f0-9-]{36}$/.test(ref)
const validProofUrl=url=>{
  if(!url)return true
  if(typeof url!=='string'||url.length>500)return false
  try{const parsed=new URL(url);return parsed.protocol==='https:'}
  catch{return false}
}

async function paystack(path,data){
  const r=await fetch('https://api.paystack.co/transaction/'+path,{
    method:data?'POST':'GET',headers:{Authorization:'Bearer '+env.PAYSTACK_SECRET_KEY,'Content-Type':'application/json'},
    body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(10000)})
  const body=await r.json()
  if(!r.ok||!body.status)throw Error('Provider unavailable')
  return body.data
}

export async function readBankDetails(client=database()){
  const {rows}=await client.query("select key,value from settings where key in ('bank_name','account_number','account_name')")
  const map=Object.fromEntries(rows.map(r=>[r.key,(r.value||'').trim()]))
  const bank={bank_name:map.bank_name||'',account_number:map.account_number||'',account_name:map.account_name||''}
  return {...bank,ready:Boolean(bank.bank_name&&/^\d{10}$/.test(bank.account_number)&&bank.account_name)}
}

export function priceItem(product,item){
  const {choices,extras}=product.options
  if(!choices.includes(item.choice)||!Array.isArray(item.extras)||new Set(item.extras).size!==item.extras.length||
    !item.extras.every(x=>typeof x==='string'&&Object.hasOwn(extras,x))||
    !Number.isInteger(item.quantity)||item.quantity<1||item.quantity>100)return null
  return product.price+item.extras.reduce((n,x)=>n+extras[x],0)
}

export async function quote(req,res){
  const {items,code}=req.body||{}
  if(!Array.isArray(items)||!items.length||items.length>50||!items.every(i=>Number.isInteger(i?.id)))return res.sendStatus(400)
  const db=database()
  const {rows}=await db.query('select id,price,options from products where is_available and id=any($1::int[])',[items.map(i=>i.id)])
  let subtotal=0
  for(const item of items){
    const p=rows.find(r=>r.id===item.id)
    const price=p&&priceItem(p,item)
    if(price==null)return res.sendStatus(409)
    subtotal+=price*item.quantity
  }
  const offer=await calculateOffer(db,items,rows,subtotal,code)
  res.set('Cache-Control','no-store').json({subtotal,...offer})
}

async function createOrder(body,provider,{requireEmail,accountId=null,recipient=null}){
  const {items,email,phone,customer,address,delivery,zone,notes,expected}=body||{}
  let fee=0
  const cleanEmail=typeof email==='string'?email.trim():''
  const cleanNotes=typeof notes==='string'?notes.trim().slice(0,500):null
  if(typeof delivery!=='boolean'||(delivery&&!areas.includes(zone))||!Array.isArray(items)||!items.length||items.length>50||
    !items.every(i=>Number.isInteger(i?.id))||typeof customer!=='string'||!customer.trim()||
    !/^(0|\+234)[789]\d{9}$/.test(String(phone||'').replaceAll(' ',''))||
    ((requireEmail||cleanEmail)&&!/^\S+@\S+\.\S+$/.test(cleanEmail))||
    (delivery&&(typeof address!=='string'||!address.trim()||address.trim().length>240)))return {status:400}
  const retryKey=provider==='bank_transfer'?body.checkoutKey:undefined
  if(retryKey!==undefined&&(typeof retryKey!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(retryKey)))return {status:400}
  const digest=value=>createHash('sha256').update(value).digest('hex')
  const key=retryKey?digest(retryKey):null
  const payload=key?digest(JSON.stringify([accountId,body])):null
  const ref='CK-'+randomUUID()
  const db=await database().connect()
  let total=fee
  let expiresAt=null
  try{
    await db.query('begin')
    if(key){
      // Serialize simultaneous attempts before looking for a committed response.
      await db.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[key])
      const {rows:[previous]}=await db.query('select order_number,total,delivery_fee,payment_expires_at,checkout_payload,transfer_recipient from orders where checkout_key=$1',[key])
      if(previous){
        await db.query('rollback')
        if(previous.checkout_payload!==payload)return {status:409}
        return {status:201,replay:true,recipient:previous.transfer_recipient,ref:previous.order_number,total:previous.total,fee:previous.delivery_fee,expiresAt:previous.payment_expires_at}
      }
    }
    if(!(await readKitchen(db,true)).status.accepting){
      await db.query('rollback')
      return {status:423}
    }
    if(delivery){
      fee=(await rates(db,true))[zone]
      total+=fee
    }
    const {rows}=await db.query('select id,name,price,options from products where is_available and id=any($1::int[]) for share',[items.map(i=>i.id)])
    const lines=[]
    for(const item of items){
      const p=rows.find(x=>x.id===item.id)
      const unit=p&&priceItem(p,item)
      if(unit==null)throw Error('invalid')
      total+=unit*item.quantity
      lines.push([item.id,item.quantity,unit,JSON.stringify({choice:item.choice,extras:item.extras}),p.name])
    }
    const offer=await calculateOffer(db,items,rows,total-fee,body.code,true)
    total-=offer.discount
    if(total!==expected)throw Error('invalid')
    const buyer=await db.query('insert into customers(name,email,phone) values($1,$2,$3) returning id',[customer.trim(),cleanEmail||null,String(phone).trim()])
    const order=await db.query(
      "insert into orders(order_number,customer_id,type,address,total,delivery_fee,notes,provider,account_id,discount,offer_title,payment_expires_at,checkout_key,checkout_payload,transfer_recipient,delivery_area) values($1,$2,$3,$4,$5,$6,$7,$8,$10,$11,$12,now()+($9::int * interval '1 minute'),$13,$14,$15,$16) returning id,payment_expires_at",
      [ref,buyer.rows[0].id,delivery?'delivery':'pickup',delivery?address.trim():null,total,fee,cleanNotes,provider,TRANSFER_EXPIRY_MINUTES,accountId,offer.discount,offer.title,key,payload,recipient,delivery?zone:null]
    )
    expiresAt=order.rows[0].payment_expires_at
    for(const row of lines)await db.query('insert into order_items(order_id,product_id,quantity,unit_price,selection,product_name) values($1,$2,$3,$4,$5,$6)',[order.rows[0].id,...row])
    await db.query('commit')
    return {status:201,ref,total,fee,expiresAt,email:cleanEmail,summary:(offer.discount?offer.title+' -NGN '+offer.discount+'\n':'')+lines.map(([id,quantity,unit,options,name])=>quantity+' × '+name+' — ₦'+(quantity*unit).toLocaleString('en-NG')).join('\n')}
  }catch(e){
    await db.query('rollback')
    if(e.message==='invalid')return {status:409}
    throw e
  }finally{db.release()}
}

export async function createTransferOrder(req,res){
  if(!env.DATABASE_URL)return res.sendStatus(503)
  const bank=await readBankDetails()
  if(!bank.ready)return res.status(503).json({error:'Bank transfer details are not configured yet.'})
  const user=await session(req)
  if(req.body?.saveToAccount&&user?.role!=='customer')return res.sendStatus(401)
  const recipient={bank_name:bank.bank_name,account_number:bank.account_number,account_name:bank.account_name}
  const result=await createOrder(req.body,'bank_transfer',{requireEmail:false,accountId:user?.accountId,recipient})
  if(result.status!==201)return res.sendStatus(result.status)
  if(!result.replay)orderEmail({email:result.email,total:result.total,type:req.body.delivery?'delivery':'pickup',status:'received'},result.ref,result.summary).catch(()=>{})
  if(!result.replay)pushOrder().catch(()=>console.warn('Order push unavailable'))
  if(!result.replay)notifyOwner(
    `New bank transfer order ${result.ref} — Clutch Kitchen`,
    newOrderMessage({reference:result.ref,customer:req.body.customer.trim(),phone:req.body.phone,delivery:req.body.delivery,zone:req.body.zone,total:result.total,provider:'bank_transfer'})
  ).catch(()=>{})
  res.status(201).json({
    reference:result.ref,
    total:result.total,
    delivery_fee:result.fee,
    provider:'bank_transfer',
    payment_expires_at:result.expiresAt,
    bank:result.recipient||recipient
  })
}

export async function submitProof(req,res){
  if(!env.DATABASE_URL)return res.sendStatus(503)
  const ref=req.params.reference
  if(!validRef(ref))return res.sendStatus(400)
  const proofUrl=typeof req.body?.proof_url==='string'?req.body.proof_url.trim():''
  if(!validProofUrl(proofUrl))return res.status(400).json({error:'Proof link must start with https://'})
  const {rows}=await database().query(
    `update orders
     set payment_status='proof_uploaded',proof_version=proof_version+1,
         payment_proof_url=case when $2<>'' then $2 else payment_proof_url end
     where order_number=$1
       and provider='bank_transfer'
       and status='received'
       and payment_status in ('awaiting_payment','proof_uploaded')
       and (payment_expires_at is null or payment_expires_at > now())
     returning payment_status,payment_proof_url`,
    [ref,proofUrl]
  )
  if(!rows.length)return res.status(409).json({error:'Order cannot accept payment proof right now.'})
  notifyOwner(
    `Payment proof submitted for ${ref} — Clutch Kitchen`,
    proofUploadedMessage({reference:ref})
  ).catch(()=>{})
  res.json({payment_status:rows[0].payment_status})
}

export async function uploadProofImage(req,res){
  if(!env.DATABASE_URL)return res.sendStatus(503)
  const ref=req.params.reference
  if(!validRef(ref))return res.sendStatus(400)
  const image=validateImageDataUrl(req.body?.image)
  if(!image.ok)return res.status(400).json({error:image.error})
  const pending=await database().query(`select 1 from orders where order_number=$1 and provider='bank_transfer'
    and status='received' and (payment_status in ('rejected','proof_uploaded') or
    (payment_status='awaiting_payment' and (payment_expires_at is null or payment_expires_at>now())))`,[ref])
  if(!pending.rowCount)return res.sendStatus(409)
  const {rows}=await storeMedia('ck-receipts',image.buffer,image.mime,key=>database().query(
    `with accepted as (
       update orders set payment_status='proof_uploaded',proof_version=proof_version+1,rejection_reason=null,payment_proof_url=$2
       where order_number=$1 and provider='bank_transfer' and status='received'
         and (payment_status in ('rejected','proof_uploaded') or (payment_status='awaiting_payment' and (payment_expires_at is null or payment_expires_at>now())))
       returning id
     )
     insert into kitchen_images(order_id,mime,object_key)
     select id,$3,$4 from accepted
     on conflict(order_id) do update set mime=excluded.mime,object_key=excluded.object_key,created_at=now()
     returning 'proof_uploaded' as payment_status`,
    [ref,'/api/admin/proofs/'+ref,image.mime,key]
  ))
  if(!rows.length)return res.status(409).json({error:'Order expired while uploading. Please contact the kitchen.'})
  notifyOwner(
    `Payment screenshot uploaded for ${ref} — Clutch Kitchen`,
    proofUploadedMessage({reference:ref})
  ).catch(()=>{})
  res.json({payment_status:rows[0].payment_status})
}

export async function initialize(req,res){
  if(!ready())return res.sendStatus(503)
  const result=await createOrder(req.body,'paystack_test',{requireEmail:true})
  if(result.status!==201)return res.sendStatus(result.status)
  const data=await paystack('initialize',{reference:result.ref,amount:result.total*100,currency:'NGN',email:result.email,callback_url:(env.FRONTEND_URL||'http://127.0.0.1:5173')+'/track?payment='+result.ref})
  if(new URL(data.authorization_url).origin!=='https://checkout.paystack.com')throw Error('Invalid redirect')
  res.json({url:data.authorization_url,reference:result.ref})
}

export function signed(raw,headers){
  let msg=raw,secret=env.PAYSTACK_SECRET_KEY,signatures=[headers['x-paystack-signature']]
  if(env.PAYSTACK_WEBHOOK_SECRET){
    secret=env.PAYSTACK_WEBHOOK_SECRET
    const parts=(headers['paystack-signature']||'').split(',').map(s=>s.trim())
    const t=parts.find(x=>x.startsWith('t='))?.slice(2)
    if(!/^\d+$/.test(t)||Math.abs(Date.now()/1000-Number(t))>300)return false
    msg=Buffer.concat([Buffer.from(t+'.'),raw])
    signatures=parts.filter(x=>x.startsWith('v1=whk_')).map(x=>x.split(':')[1])
  }
  const digest=createHmac('sha512',secret).update(msg).digest()
  return signatures.some(x=>/^[a-f0-9]{128}$/.test(x)&&timingSafeEqual(digest,Buffer.from(x,'hex')))
}

export async function webhook(req,res){
  if(!ready()||!Buffer.isBuffer(req.body)||!signed(req.body,req.headers))return res.sendStatus(401)
  const event=JSON.parse(req.body)
  const ref=event.data?.reference
  if(event.event!=='charge.success'||!validRef(ref))return res.sendStatus(200)
  const data=await paystack('verify/'+ref)
  if(data.domain!=='test'||data.reference!==ref||data.currency!=='NGN'||data.status!=='success'||!Number.isSafeInteger(data.amount))return res.sendStatus(409)
  const {rows}=await database().query(
    `update orders o set payment_status='paid',status='confirmed'
     from customers c
     where o.order_number=$1 and o.customer_id=c.id and o.total::bigint*100=$2
       and o.payment_status='awaiting_payment' and o.status='received' and o.provider='paystack_test'
     returning o.total, o.type, c.email`,
    [ref,data.amount]
  )
  if(rows[0]){
    orderEmail({...rows[0],status:'confirmed'},ref,'Paystack test only. No real funds were transferred.').catch(()=>{})
    notifyOwner('Paystack test order confirmed',ref+' · Test payment only.').catch(()=>{})
  }
  return res.sendStatus(200)
}

export async function orderStatus(req,res){
  if(!validRef(req.params.reference))return res.sendStatus(400)
  await expireUnpaidOrders().catch(()=>{})
  const {rows}=await database().query(
    `select status,payment_status,total,discount,offer_title,type,provider,payment_expires_at,delivery_fee,delivery_area,transfer_recipient,cancellation_reason,rejection_reason,refund_reason,refunded_at,
      (select json_agg(json_build_object('name',coalesce(i.product_name,p.name),
        'count',i.quantity,'price',i.unit_price,'options',i.selection) order by i.id)
       from order_items i left join products p on p.id=i.product_id where i.order_id=o.id) as lines
     from orders o where order_number=$1 and provider in ('paystack_test','bank_transfer')`,
    [req.params.reference]
  )
  if(!rows.length)return res.sendStatus(404)
  const {transfer_recipient,...order}=rows[0]
  if(order.provider==='bank_transfer'&&['awaiting_payment','proof_uploaded'].includes(order.payment_status)){
    const bank=transfer_recipient?{...transfer_recipient,ready:true}:await readBankDetails()
    if(bank.ready)order.bank={bank_name:bank.bank_name,account_number:bank.account_number,account_name:bank.account_name}
  }
  res.set('Cache-Control','no-store').json(order)
}
