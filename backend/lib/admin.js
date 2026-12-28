import {pushRoutes} from './push.js'
import {rates,areas,saveRates} from './delivery.js'
import {stories,storyRoutes} from './stories.js'
import {listOffers,manageOffer} from './offers.js'
import {readKitchen,updateKitchen} from './kitchen.js'
import {menuPath,menuUpload,proofImage} from './images.js'
import {Router} from 'express'
import {session,browserWrite,logout} from './accounts.js'
import {rateLimit} from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import {database} from './db.js'
import {expireUnpaidOrders} from './expiry.js'
import {notifyOwner,newCateringMessage,orderEmail,emailConfigured,sendEmail} from './notify.js'
import {isAllowedUploadedImageUrl} from './uploads.js'

const status=['New','Quoted','Accepted','Deposit paid','Completed','Declined']
const values=['new','quote_sent','accepted','deposit_paid','completed','declined']
const stages=['received','confirmed','preparing','out_for_delivery','completed','cancelled']
const valid=s=>typeof s==='string'&&s.trim().length>0
const admin=Router()
const jwtOptions={audience:'ck-admin',issuer:'ck-api'}
const dummy=bcrypt.hashSync('unavailable account',12)
admin.use((req,res,next)=>{res.set('Cache-Control','no-store');next()})
admin.post('/login',rateLimit({windowMs:900000,limit:10,skipSuccessfulRequests:true}),async(req,res)=>{
  const {email,password}=req.body||{}
  if(!valid(email)||!valid(password)||Buffer.byteLength(password)>72)return res.sendStatus(401)
  if(!(process.env.JWT_SECRET?.length>=32))return res.sendStatus(503)
  const {rows:[user]}=await database().query('select id,password_hash,session_version from admins where email=$1',[email.trim().toLowerCase()])
  if(!await bcrypt.compare(password,user?.password_hash||dummy)||!user)return res.sendStatus(401)
  res.json({token:jwt.sign({version:user.session_version},process.env.JWT_SECRET,{...jwtOptions,subject:String(user.id),expiresIn:'30m',algorithm:'HS256'})})
})
admin.use(async(req,res,next)=>{
  if(!req.get('authorization')){
    if(req.method!=='GET'&&!browserWrite(req,req.path==='/stories'))return res.sendStatus(403)
    const user=await session(req)
    if(user?.role!=='admin')return res.sendStatus(401)
    req.owner=user
    return next()
  }
  let claims
  try{claims=jwt.verify(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1],process.env.JWT_SECRET,{...jwtOptions,algorithms:['HS256']})}
  catch{return res.sendStatus(401)}
  const {rowCount}=await database().query('select id from admins where id=$1 and session_version=$2',[claims.sub,claims.version??0])
  if(!rowCount)return res.sendStatus(401)
  req.owner={id:claims.sub,version:claims.version??0}
  next()
})
admin.post('/password',rateLimit({windowMs:900000,limit:5,skipSuccessfulRequests:true}),async(req,res)=>{
  const {current,password,confirm}=req.body||{}
  if(!valid(current)||Buffer.byteLength(current)>72||!valid(password)||
     Array.from(password).length<15||Buffer.byteLength(password)>72||
     password!==confirm||password===current)return res.sendStatus(400)
  const {id,version}=req.owner
  const db=database()
  const {rows:[owner]}=await db.query('select password_hash from admins where id=$1 and session_version=$2',[id,version])
  if(!owner)return res.sendStatus(401)
  if(!await bcrypt.compare(current,owner.password_hash))return res.sendStatus(403)
  const hash=await bcrypt.hash(password,12)
  const result=await db.query('update admins set password_hash=$1,reset_digest=null,reset_expires_at=null,session_version=session_version+1 where id=$2 and session_version=$3',[hash,id,version])
  if(!result.rowCount)return res.sendStatus(401)
  if(!req.get('authorization'))await logout(req,res)
  res.json({changed:true})
})
pushRoutes(admin)
storyRoutes(admin)
admin.post('/delivery-fees',saveRates)
admin.post('/offers',manageOffer)
admin.post('/kitchen',updateKitchen)
admin.get('/dashboard',async(req,res)=>{
  const db=database()
  await expireUnpaidOrders(db).catch(()=>{})
  const {rows:orders}=await db.query(`
    select o.order_number id, c.name buyer,c.phone,o.address,o.notes,o.delivery_fee,o.delivery_area,o.transfer_verified_at,o.discount,o.offer_title,o.total amount,o.type='pickup' pickup,
    o.status,o.payment_status,o.provider,o.proof_version,o.cancellation_reason,o.rejection_reason,o.refund_reason,o.refund_reference,o.refunded_at,o.payment_proof_url,o.payment_expires_at,
    (now() at time zone 'Africa/Lagos')::date-(o.created_at at time zone 'Africa/Lagos')::date as day,
    json_agg(json_build_object('name',coalesce(i.product_name,p.name),'quantity',i.quantity,'options',i.selection)) as lines
    from orders o join customers c on c.id=o.customer_id join order_items i on i.order_id=o.id
    join products p on p.id=i.product_id group by o.id,c.id order by o.created_at desc`)
  for(const o of orders){
    o.step=o.status==='ready_for_pickup'?3:stages.indexOf(o.status)
    o.dish=o.lines.map(l=>l.quantity+' × '+l.name+' '+[l.options.choice,...(l.options.extras||[])].filter(Boolean).join(', ')).join(' · ')
  }
  for(const o of orders)if(o.discount)o.dish+=' · '+o.offer_title+' (-NGN '+o.discount+')'
  const {rows:products}=await db.query('select p.id,p.name,p.description as "desc",p.image_url image,p.price,p.is_available available,c.name category from products p join categories c on c.id=p.category_id order by p.id')
  const {rows:catering}=await db.query(`select r.id,c.name buyer,c.phone,concat_ws(' · ',r.event_type,p.name) name,
    r.event_date::text date,r.guests,r.location venue,r.notes request,r.kitchen_notes notes,r.quote_amount quote,r.status
    from catering_requests r join customers c on r.customer_id=c.id left join catering_packages p on p.id=r.package_id order by r.created_at desc`)
  for(const r of catering)r.status=status[values.indexOf(r.status)]
  const {rows:packages}=await db.query('select id,name,description,guests_min guests,guests_max,price,is_active available from catering_packages order by id')
  const feedback=await db.query(`select id,customer_name buyer,order_reference,rating,topic,message,is_approved approved,owner_reply reply,created_at::text created
    from feedback order by created_at desc limit 100`).then(r=>r.rows).catch(()=>[])
  const profile=await readProfile()
  res.json({fees:await rates(),stories:await stories(true),offers:await listOffers(true),kitchen:await readKitchen(),orders,products,catering,packages,feedback,profile,uploadsReady:true,notifications:{email:emailConfigured(),ownerEmail:Boolean(profile.owner_email||process.env.OWNER_ALERT_EMAIL||process.env.OWNER_EMAIL),whatsapp:Boolean(profile.public_whatsapp)}})
})
admin.post('/orders',async(req,res)=>{
  const {id,step}=req.body
  if(![2,3,4].includes(step))return res.sendStatus(400)
  const {rowCount,rows}=await database().query(`update orders o set status=case when $2='out_for_delivery' and type='pickup' then 'ready_for_pickup' else $2 end
    from customers c where c.id=o.customer_id and order_number=$1 and payment_status='paid' and (status=$3 or (status='ready_for_pickup' and $3='out_for_delivery')) returning c.email,o.type,o.total,o.status,o.provider`,[id,stages[step],stages[step-1]])
  if(rows?.[0])orderEmail(rows[0],id).catch(()=>{})
  res.status(rowCount?200:409).json({updated:rowCount})
})
// Match the exact state reviewed by the owner, including receipt replacements.
admin.post('/orders/resolve',async(req,res)=>{
  const {id,action,reason,reference,expectedStatus,expectedPayment,version,returned}=req.body||{}
  if(!valid(id)||!valid(reason)||reason.length>300||!Number.isInteger(version)||
    !valid(expectedStatus)||!valid(expectedPayment)||!['cancel','reject','refund'].includes(action))return res.sendStatus(400)
  if(action==='refund'&&(!valid(reference)||reference.length>100||returned!==true))return res.sendStatus(400)
  const changes={
    reject:"payment_status='rejected',rejection_reason=$2",
    cancel:"status='cancelled',cancellation_reason=$2,payment_status=case when o.payment_status='paid' then 'refund_pending' else 'cancelled' end",
    refund:"payment_status='refunded',refund_reason=$2,refund_reference=$7,refunded_at=now()"
  }
  const rules={
    reject:"o.status='received' and o.payment_status='proof_uploaded'",
    cancel:"o.status not in ('completed','cancelled') and o.payment_status in ('paid','awaiting_payment','proof_uploaded','rejected')",
    refund:"((o.status='cancelled' and o.payment_status='refund_pending') or (o.status='completed' and o.payment_status='paid'))"
  }
  const args=[id,reason.trim(),req.owner.id,expectedStatus,expectedPayment,version]
  if(action==='refund')args.push(reference.trim())
  const {rows:[order]}=await database().query(
    'update orders o set '+changes[action]+', decision_by=$3 from customers c '+
    "where o.customer_id=c.id and o.order_number=$1 and o.provider='bank_transfer' "+
    'and o.status=$4 and o.payment_status=$5 and o.proof_version=$6 and '+rules[action]+
    ' returning o.payment_status,o.total,o.type,c.email,o.proof_version',args)
  if(!order)return res.sendStatus(409)
  orderEmail({...order,status:order.payment_status},id,reason.trim()).catch(()=>{})
  res.json({updated:true})
})
admin.post('/orders/confirm-payment',async(req,res)=>{
  const {id,version,received,amount}=req.body||{}
  if(received!==true||!Number.isInteger(version)||version<0||!Number.isSafeInteger(amount)||amount<=0)return res.sendStatus(400)
  if(!valid(id)||!/^CK-[a-f0-9-]{36}$/.test(id))return res.sendStatus(400)
  const {rows}=await database().query(
    `update orders o
     set payment_status='paid', status='confirmed',transfer_verified_at=now(),transfer_verified_by=$4
     from customers c
     where o.order_number=$1
       and o.customer_id=c.id and o.proof_version=$2 and o.total=$3
       and o.provider='bank_transfer'
       and o.status='received'
       and (o.payment_status='proof_uploaded' or (o.payment_status='awaiting_payment'
         and (o.payment_expires_at is null or o.payment_expires_at > now())))
     returning o.total, o.type, c.email`,
    [id,version,amount,req.owner.id]
  )
  if(rows[0])orderEmail({...rows[0],status:'confirmed'},id).catch(()=>{})
  res.status(rows.length?200:409).json({confirmed:Boolean(rows.length)})
})
admin.post('/feedback',async(req,res)=>{
  const {id,approved,reply}=req.body||{}
  if(!Number.isInteger(id)||typeof approved!=='boolean')return res.sendStatus(400)
  const cleanReply=typeof reply==='string'?reply.trim().slice(0,600):null
  const result=await database().query(
    'update feedback set is_approved=$1, owner_reply=$2 where id=$3',
    [approved,cleanReply||null,id]
  )
  res.status(result.rowCount?200:404).json({updated:result.rowCount})
})
admin.post('/orders/expire',async(req,res)=>{
  const result=await expireUnpaidOrders()
  res.json(result)
})
admin.post('/upload',menuUpload)
admin.get('/proofs/:reference',proofImage)
admin.post('/products',async(req,res)=>{
  const {name,category,price,image,available,id}=req.body
  const validLocalImage=/^\/(?:(?:10|22|3|33|5|indomie|stir-fry|risky-burger|noodles|zobo)\.jpg|(?:risky-burger|zobo)\.svg)$/.test(image)
  if(!valid(name)||!valid(category)||!Number.isSafeInteger(price)||price<1||typeof available!=='boolean'||
    (!validLocalImage&&!menuPath.test(image)&&!isAllowedUploadedImageUrl(image)))return res.sendStatus(400)
  const db=database()
  const {rows:[c]}=await db.query('select id from categories where lower(name)=lower($1) limit 1',[category.trim()])
  const categoryId=c?.id??(await db.query('insert into categories(name) values($1) returning id',[category.trim()])).rows[0].id
  const args=[name.trim(),categoryId,price,image,available,req.body.desc||'']
  const result=id?await db.query('update products set name=$1,category_id=$2,price=$3,image_url=$4,is_available=$5,description=$6 where id=$7',[...args,id]):
    await db.query('insert into products(name,category_id,price,image_url,is_available,description,options) values($1,$2,$3,$4,$5,$6,$7)',[...args,{choices:['Regular'],extras:{}}])
  res.status(result.rowCount?200:404).json({updated:result.rowCount})
})
admin.post('/catering',async(req,res)=>{
  const {id,quote,notes}=req.body
  const state=values[status.indexOf(req.body.status)]
  const amount=quote?Number(quote):null
  if(!state||(!amount&&!['new','declined'].includes(state))||(amount!==null&&(!Number.isSafeInteger(amount)||amount<1)))return res.sendStatus(400)
  const result=await database().query(`with previous as (
    select id,status,quote_amount from catering_requests where id=$4 for update
  ) update catering_requests r set status=$1,quote_amount=$2,kitchen_notes=$3
    from previous p, customers c where r.id=p.id and r.customer_id=c.id
    returning c.email,p.status as prior,p.quote_amount as prior_amount,r.event_date::text as day`,[state,amount,notes,id])
  const row=result.rows[0]
  if(row?.email&&state!=='new'&&(row.prior!==state||Number(row.prior_amount)!==Number(amount))){
    const quote=amount&&state!=='declined'?' · Quote ₦'+amount.toLocaleString('en-NG'):''
    const next=state==='quote_sent'?' Please contact the kitchen to discuss your quote. Your date is not yet reserved.':''
    sendEmail({to:row.email,subject:'Clutch Kitchen · EV-'+id+' · '+req.body.status,text:'Catering request EV-'+id+' · '+row.day+' · '+req.body.status+quote+'.'+next}).catch(()=>{})
  }
  res.status(result.rowCount?200:404).json({updated:result.rowCount})
})
export async function catering(req,res){
  const {Name,Phone,Location,Guests,Date:day,Event,Package,Notes,Email=''}=req.body||{}
  if(typeof Email!=='string'||Email.length>254||(Email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(Email.trim())))return res.sendStatus(400)
  if(![Name,Phone,Location,day,Event,Package].every(valid)||!/^(0|\+234)[789]\d{9}$/.test(Phone.replaceAll(' ',''))||
    !Number.isInteger(+Guests)||+Guests<1||+Guests>2147483647||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<new Date().toLocaleDateString('sv-SE',{timeZone:'Africa/Lagos'}))return res.sendStatus(400)
  const {rows:[r]}=await database().query(`with eligible as (
    select id from catering_packages where name=$7 and is_active and $4::integer>=guests_min
      and (guests_max is null or $4::integer<=guests_max)
    union all select null::integer where $7='Build your own'
    limit 1
  ), buyer as (insert into customers(name,phone,email) select $1,$2,$9 from eligible returning id)
    insert into catering_requests(customer_id,event_date,guests,location,event_type,package_id,notes)
    select buyer.id,$3,$4,$5,$6,eligible.id,$8 from buyer cross join eligible returning id`,
    [Name,Phone,day,Guests,Location,Event,Package,Notes,Email.trim()||null])
  if(!r)return res.status(409).json({error:'Check the package and guest count.'})
  const reference='EV-'+r.id
  if(Email)sendEmail({to:Email.trim(),subject:'Clutch Kitchen · Catering request '+reference,text:'We received your enquiry for '+Guests+' guests on '+day+'. Your reference is '+reference+'. We will contact you about availability and pricing. This does not reserve your date.',key:'enquiry-'+reference}).catch(()=>{})
  notifyOwner(
    `New catering request ${reference} — Clutch Kitchen`,
    newCateringMessage({reference,name:Name,phone:Phone,eventType:Event,date:day,guests:Guests,location:Location})
  ).catch(()=>{})
  res.status(201).json({reference})
}
export default admin

const publicProfileKeys=['public_phone','public_whatsapp','location','opening_hours','service_areas','story','public_email']
const bankKeys=['bank_name','account_number','account_name']
const alertKeys=['owner_email','owner_whatsapp']
const profileKeys=[...publicProfileKeys,...bankKeys,...alertKeys]
async function readProfile(keys=profileKeys){
  const {rows}=await database().query('select key,value from settings where key=any($1::text[])',[keys])
  return Object.fromEntries(rows.map(r=>[r.key,r.value]))
}
export async function profile(req,res){
  const info=await readProfile(publicProfileKeys)
  const {status}=await readKitchen()
  res.set('Cache-Control','no-store').json({...info,service_areas:areas.join(', '),opening_hours:status.hours||info.opening_hours,kitchen:status})
}
admin.post('/profile',async(req,res)=>{
  const values=profileKeys.map(k=>{
    const value=k==='service_areas'?areas.join(', '):req.body[k]??''
    if(typeof value!=='string')return value
    if(['public_phone','public_whatsapp','account_number','owner_whatsapp'].includes(k))return value.replace(/[ ()-]/g,'')
    return value.trim()
  })
  if(values.some(v=>typeof v!=='string'||v.length>600)||
    (values[6]&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values[6]))||
    (values[10]&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values[10]))||
    [values[0],values[1],values[11]].some(v=>v&&!/^\+?[0-9]{10,15}$/.test(v))||
    (values.slice(7,10).some(Boolean)&&(!values[7]||!/^\d{10}$/.test(values[8])||!values[9])))return res.sendStatus(400)
  await database().query('update settings s set value=p.v from unnest($1::text[],$2::text[]) as p(k,v) where s.key=p.k',[profileKeys,values])
  res.json({updated:true})
})
admin.post('/packages',async(req,res)=>{
  const {id,name,description,guests,available,guests_max=null,price=null}=req.body
  if(guests>2147483647||[guests_max,price].some(n=>n!==null&&(!Number.isInteger(n)||n<1||n>2147483647))||
    (guests_max!==null&&guests_max<guests))return res.sendStatus(400)
  if(!valid(name)||!valid(description)||!Number.isInteger(guests)||guests<1||typeof available!=='boolean'||name.trim()==='Build your own')return res.sendStatus(400)
  const db=database()
  const duplicate=await db.query('select 1 from catering_packages where lower(name)=lower($1) and id is distinct from $2',[name.trim(),id])
  if(duplicate.rowCount)return res.sendStatus(409)
  const args=[name.trim(),description.trim(),guests,available,guests_max,price]
  const result=id?await db.query('update catering_packages set name=$1,description=$2,guests_min=$3,is_active=$4,guests_max=$5,price=$6 where id=$7',[...args,id]):
    await db.query('insert into catering_packages(name,description,guests_min,is_active,guests_max,price) values($1,$2,$3,$4,$5,$6)',args)
  res.status(result.rowCount?200:404).json({updated:result.rowCount})
})

