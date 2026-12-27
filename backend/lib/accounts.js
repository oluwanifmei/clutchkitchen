import {areas} from './delivery.js'
import {storefrontLink,emailConfigured,sendEmail} from './notify.js'
import {Router} from 'express'
import {rateLimit} from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import {randomBytes,createHash} from 'node:crypto'
import {database} from './db.js'

const router=Router()
const cookie='ck_session'
const hash=value=>createHash('sha256').update(value).digest('hex')
const dummy=bcrypt.hashSync('unused credential',12)
const settings={httpOnly:true,sameSite:'lax',path:'/api',secure:!!process.env.RENDER||process.env.NODE_ENV==='production'||process.env.FRONTEND_URL?.startsWith('https://')}
function digest(req){
  const match=req.headers?.cookie?.match(/(?:^|;\s*)ck_session=([a-f0-9]{64})(?:;|$)/)
  return match?hash(match[1]):null
}
export function browserWrite(req,story=false){
  return (req.is('application/json')||story&&req.is('image/*','video/*'))&&req.get('X-Clutch')==='storefront'&&
    (!req.get('origin')||req.get('origin')===(process.env.FRONTEND_URL||'http://127.0.0.1:5173'))
}
export async function session(req){
  const key=digest(req)
  if(!key)return null
  const {rows:[row]}=await database().query(
    'select s.customer_id,a.id,a.session_version,coalesce(a.email,c.email) email,c.full_name from account_sessions s '+
    'left join admins a on a.id=s.admin_id and a.session_version=s.admin_version '+
    'left join customer_accounts c on c.id=s.customer_id where s.digest=$1 and s.expires_at>now()',[key])
  if(!row?.email)return null
  return row.id?{role:'admin',email:row.email,name:'Administrator',id:row.id,version:row.session_version}:
    {role:'customer',email:row.email,name:row.full_name,accountId:row.customer_id}
}
export async function logout(req,res){
  if(digest(req))await database().query('delete from account_sessions where digest=$1',[digest(req)])
  res.clearCookie(cookie,settings)
}
router.use((req,res,next)=>{
  res.set('Cache-Control','no-store')
  if(req.method==='POST'&&!browserWrite(req))return res.sendStatus(403)
  next()
})
router.get('/orders',async(req,res)=>{
  const user=await session(req)
  if(user?.role!=='customer')return res.sendStatus(401)
  const before=req.query.before===undefined?null:Number(req.query.before)
  if(before!==null&&(!Number.isInteger(before)||before<1||before>2147483647))return res.sendStatus(400)
  const {rows}=await database().query(`
    select o.id,o.order_number reference,o.type,o.delivery_area,o.total,o.discount,o.offer_title,o.delivery_fee,o.created_at,o.status,
      o.payment_status,o.payment_expires_at,
      (select json_agg(json_build_object('id',i.product_id,'name',coalesce(i.product_name,p.name),
         'quantity',i.quantity,'price',i.unit_price,'selection',i.selection) order by i.id)
       from order_items i left join products p on p.id=i.product_id where i.order_id=o.id) lines
    from orders o where o.account_id=$1 and o.provider='bank_transfer'
      and ($2::int is null or o.id<$2) order by o.id desc limit 13`,[user.accountId,before])
  res.json({orders:rows.slice(0,12),next:rows.length>12?rows[11].id:null})
})
router.get('/session',async(req,res)=>res.json({user:await session(req)}))
router.post('/logout',async(req,res)=>{await logout(req,res);res.json({ok:true})})
router.post(['/login','/register'],rateLimit({windowMs:900000,limit:15,skipSuccessfulRequests:true}),async(req,res)=>{
  const register=req.path==='/register'
  const {password}=req.body||{}
  const email=typeof req.body?.email==='string'?req.body.email.trim().toLowerCase():''
  const name=typeof req.body?.name==='string'?req.body.name.trim():''
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||
    typeof password!=='string'||!password.trim()||Buffer.byteLength(password)>72||
    (register&&(!name||name.length>90||Array.from(password).length<8)))return res.sendStatus(400)
  const db=database()
  const {rows:[admin]}=await db.query('select id,email,password_hash,session_version from admins where email=$1',[email])
  let customer
  if(register){
    const encoded=await bcrypt.hash(password,12)
    if(admin)return res.sendStatus(409)
    const result=await db.query('insert into customer_accounts(email,full_name,password_hash) values($1,$2,$3) on conflict(email) do nothing returning id,full_name',[email,name,encoded])
    customer=result.rows[0]
    if(!customer)return res.sendStatus(409)
  }else{
    if(!admin)customer=(await db.query('select id,full_name,password_hash from customer_accounts where email=$1',[email])).rows[0]
    const ok=await bcrypt.compare(password,admin?.password_hash||customer?.password_hash||dummy)
    if(!ok||(!admin&&!customer))return res.sendStatus(401)
  }
  const key=randomBytes(32).toString('hex')
  const seconds=admin?1800:86400
  await db.query('delete from account_sessions where digest=$1 or expires_at<=now()',[digest(req)])
  await db.query("insert into account_sessions(digest,customer_id,admin_id,admin_version,expires_at) values($1,$2,$3,$4,now()+$5*interval '1 second')",
    [hash(key),customer?.id,admin?.id,admin?.session_version,seconds])
  res.cookie(cookie,key,{...settings,maxAge:seconds*1000})
  if(register)void sendEmail({to:email,subject:'Welcome to Clutch Kitchen',key:'welcome-'+customer.id,
    text:'Thanks for joining Clutch Kitchen! Save your favourite dishes and delivery addresses, then reorder from your order history. If you didn’t create this account, please contact the kitchen.',
    action:{path:'/menu',label:'Explore the menu'}})
  res.json({user:{name:admin?'Administrator':customer.full_name,email,accountId:customer?.id,role:admin?'admin':'customer'}})
})
function recoveryEmail(url){
  return `<div style="background:#fff9eb;padding:24px 12px;font:16px/1.6 Arial,sans-serif;color:#003f40">
    <div style="max-width:480px;margin:auto;background:white;border-radius:18px;overflow:hidden">
      <div style="background:#005958;color:white;padding:18px 24px;border-bottom:4px solid #ffbf09;font:bold 22px Arial">CLUTCH <i style="color:#ffca31">Kitchen</i></div>
      <div style="padding:24px"><h1 style="font:30px Georgia;margin:0">${url?'Reset your password':'Password updated'}</h1>
      ${url?`<p>Use this private link once within 20 minutes to choose a new password.</p>
        <a style="display:inline-block;padding:12px 24px;border-radius:30px;background:#ffca31;color:#003f40;font-weight:bold;text-decoration:none" href="${url}">Reset password</a>
        <p>Never share this link. If you didn’t request a reset, you can ignore this email.</p>`:
        '<p>Your previous sessions have ended. If you didn’t change your password, recover your account immediately and contact Clutch Kitchen.</p>'}
      </div>
    </div>
  </div>`
}

const recoveryLimit=rateLimit({windowMs:900000,limit:12})
router.post('/forgot',recoveryLimit,async(req,res)=>{
  const email=typeof req.body?.email==='string'?req.body.email.trim().toLowerCase():''
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return res.sendStatus(400)
  const link=storefrontLink('/reset-password#')
  if(!link||!emailConfigured())return res.sendStatus(503)
  const secret=randomBytes(32).toString('hex')
  // Always run both lookups. A new request replaces the previous link after a cooldown.
  const {rows:[recipient]}=await database().query(`
    with owner as (update admins set reset_digest=$2,reset_expires_at=now()+interval '20 minutes'
      where email=$1 and (reset_expires_at is null or reset_expires_at<now()+interval '18 minutes') returning email),
    customer as (update customer_accounts set reset_digest=$3,reset_expires_at=now()+interval '20 minutes'
      where email=$1 and not exists(select 1 from admins where email=$1)
      and (reset_expires_at is null or reset_expires_at<now()+interval '18 minutes') returning email)
    select 'a' kind,email from owner union all select 'c',email from customer`,
    [email,hash('a'+secret),hash('c'+secret)])
  res.json({ok:true})
  if(recipient)void sendEmail({to:recipient.email,html:recoveryEmail(link+recipient.kind+secret),subject:'Reset your Clutch Kitchen password',
    text:'Choose a new password using this private, single-use link within 20 minutes:\n\n'+link+recipient.kind+secret+
      '\n\nNever share this link. If you did not request it, you can ignore this email.'})
})

router.post('/reset',rateLimit({windowMs:900000,limit:12}),async(req,res)=>{
  const {token,password,confirm}=req.body||{}
  if(typeof token!=='string'||!/^([ac])[a-f0-9]{64}$/.test(token))return res.sendStatus(410)
  const owner=token.startsWith('a')
  if(typeof password!=='string'||!password.trim()||password!==confirm||
    Array.from(password).length<(owner?15:8)||Buffer.byteLength(password)>72)return res.sendStatus(400)
  const encoded=await bcrypt.hash(password,12)
  const {rows:[changed]}=await database().query(`
    with changed as (update ${owner?'admins':'customer_accounts'}
      set password_hash=$2,reset_digest=null,reset_expires_at=null${owner?',session_version=session_version+1':''}
      where reset_digest=$1 and reset_expires_at>clock_timestamp() returning id,email),
    revoked as (delete from account_sessions where ${owner?'admin_id':'customer_id'} in (select id from changed))
    select email from changed`,[hash(token),encoded])
  if(!changed)return res.sendStatus(410)
  res.json({ok:true})
  void sendEmail({to:changed.email,html:recoveryEmail(),subject:'Your Clutch Kitchen password changed',
    text:'Your password has been reset and previous sessions have ended. If this was unexpected, recover your account immediately and contact Clutch Kitchen.'})
})
// The session determines ownership. Never use a customer ID supplied by a browser.
router.use('/saved',rateLimit({windowMs:60000,limit:80}),async(req,res,next)=>{
  const user=await session(req)
  if(user?.role!=='customer')return res.sendStatus(401)
  req.customerId=user.accountId
  next()
})
router.get('/saved/favourites',async(req,res)=>{
  const {rows}=await database().query('select product_id from customer_favourites where account_id=$1',[req.customerId])
  res.json({ids:rows.map(row=>row.product_id)})
})
router.post('/saved/favourites',async(req,res)=>{
  const {id,saved}=req.body||{}
  if(!Number.isInteger(id)||id<1||id>2147483647||typeof saved!=='boolean')return res.sendStatus(400)
  const result=await database().query(saved?
    'insert into customer_favourites(account_id,product_id) select $1,id from products where id=$2 and is_available on conflict do nothing':
    'delete from customer_favourites where account_id=$1 and product_id=$2',[req.customerId,id])
  if(saved&&!result.rowCount){
    const existing=await database().query('select 1 from customer_favourites where account_id=$1 and product_id=$2',[req.customerId,id])
    if(!existing.rowCount)return res.sendStatus(404)
  }
  res.json({ok:true})
})
router.get('/saved/addresses',async(req,res)=>{
  const {rows}=await database().query('select id,label,address,zone from delivery_addresses where account_id=$1 order by slot',[req.customerId])
  res.json({addresses:rows})
})
router.post('/saved/addresses',async(req,res)=>{
  const {id,action,zone}=req.body||{}
  const owner=req.customerId
  const db=database()
  if(!['add','edit','delete'].includes(action))return res.sendStatus(400)
  if(action!=='add'&&(typeof id!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)))return res.sendStatus(400)
  if(action==='delete'){
    const result=await db.query('delete from delivery_addresses where account_id=$1 and id=$2',[owner,id])
    return result.rowCount?res.json({ok:true}):res.sendStatus(404)
  }
  const field=name=>typeof req.body[name]==='string'?req.body[name].trim():''
  const label=field('label'),address=field('address')
  if(!label||label.length>32||!address||address.length>240||/[\x00-\x1f]/.test(label+address)||
    !areas.includes(zone))return res.sendStatus(400)
  const params=[owner,label,address,zone]
  try{
    const result=action==='edit'?
      await db.query('update delivery_addresses set label=$2,address=$3,zone=$4 where account_id=$1 and id=$5 returning id,label,address,zone',[...params,id]):
      await db.query(`insert into delivery_addresses(account_id,label,address,zone,slot)
        select $1,$2,$3,$4,n from generate_series(1,5) n
        where not exists(select 1 from delivery_addresses where account_id=$1 and slot=n)
        order by n limit 1 returning id,label,address,zone`,params)
    if(!result.rowCount)return res.sendStatus(action==='edit'?404:409)
    res.json(result.rows[0])
  }catch(error){
    if(error.code==='23505')return res.sendStatus(409)
    throw error
  }
})
export default router
