import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto'
import {database} from './db.js'

const env=process.env
export const ready=()=>Boolean(env.PAYSTACK_SECRET_KEY?.startsWith('sk_test_')&&env.DATABASE_URL)
const validRef=ref=>/^CK-[a-f0-9-]{36}$/.test(ref)
async function paystack(path,data){
  const r=await fetch('https://api.paystack.co/transaction/'+path,{
    method:data?'POST':'GET',headers:{Authorization:'Bearer '+env.PAYSTACK_SECRET_KEY,'Content-Type':'application/json'},
    body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(10000)})
  const body=await r.json()
  if(!r.ok||!body.status)throw Error('Provider unavailable')
  return body.data
}
export function priceItem(product,item){
  const {choices,extras}=product.options
  if(!choices.includes(item.choice)||!Array.isArray(item.extras)||new Set(item.extras).size!==item.extras.length||
    !item.extras.every(x=>typeof x==='string'&&Object.hasOwn(extras,x))||
    !Number.isInteger(item.quantity)||item.quantity<1||item.quantity>100)return null
  return product.price+item.extras.reduce((n,x)=>n+extras[x],0)
}
export async function initialize(req,res){
  if(!ready())return res.sendStatus(503)
  const {items,email,phone,customer,address,delivery,zone,notes,expected}=req.body||{}
  const fee=delivery?new Map([['Zone A',800],['Zone B',1500],['Zone C',2200]]).get(zone):0
  if(typeof delivery!=='boolean'||fee===undefined||!Array.isArray(items)||!items.length||items.length>50||
    !items.every(i=>Number.isInteger(i?.id))||typeof customer!=='string'||!customer.trim()||
    !/^(0|\+234)[789]\d{9}$/.test(String(phone).replaceAll(' ',''))||!/^\S+@\S+\.\S+$/.test(email)||
    (delivery&&(typeof address!=='string'||!address.trim())))return res.sendStatus(400)
  const ref='CK-'+randomUUID()
  const db=await database().connect()
  let total=fee
  try{
    await db.query('begin')
    const {rows}=await db.query('select id,name,price,options from products where is_available and id=any($1::int[]) for share',[items.map(i=>i.id)])
    const lines=[]
    for(const item of items){
      const p=rows.find(x=>x.id===item.id)
      const unit=p&&priceItem(p,item)
      if(unit==null)throw Error('invalid')
      total+=unit*item.quantity
      lines.push([item.id,item.quantity,unit,JSON.stringify({choice:item.choice,extras:item.extras}),p.name])
    }
    if(total!==expected)throw Error('invalid')
    const buyer=await db.query('insert into customers(name,email,phone) values($1,$2,$3) returning id',[customer,email,phone])
    const order=await db.query("insert into orders(order_number,customer_id,type,address,total,delivery_fee,notes,provider) values($1,$2,$3,$4,$5,$6,$7,'paystack_test') returning id",[ref,buyer.rows[0].id,delivery?'delivery':'pickup',delivery?address:null,total,fee,notes])
    for(const row of lines)await db.query('insert into order_items(order_id,product_id,quantity,unit_price,selection,product_name) values($1,$2,$3,$4,$5,$6)',[order.rows[0].id,...row])
    await db.query('commit')
  }catch(e){
    await db.query('rollback')
    if(e.message==='invalid')return res.sendStatus(409)
    throw e
  }finally{db.release()}
  const data=await paystack('initialize',{reference:ref,amount:total*100,currency:'NGN',email,callback_url:(env.FRONTEND_URL||'http://127.0.0.1:5173')+'/track?payment='+ref})
  if(new URL(data.authorization_url).origin!=='https://checkout.paystack.com')throw Error('Invalid redirect')
  res.json({url:data.authorization_url,reference:ref})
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
  await database().query("update orders set payment_status='paid',status='confirmed' where order_number=$1 and total::bigint*100=$2 and payment_status='awaiting_payment' and status='received' and provider='paystack_test'",[ref,data.amount])
  return res.sendStatus(200)
}
export async function orderStatus(req,res){
  if(!validRef(req.params.reference))return res.sendStatus(400)
  const {rows}=await database().query("select status,payment_status,total,type from orders where order_number=$1 and provider='paystack_test'",[req.params.reference])
  if(!rows.length)return res.sendStatus(404)
  res.set('Cache-Control','no-store').json(rows[0])
}

