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
export function browserWrite(req){
  return req.is('application/json')&&req.get('X-Clutch')==='storefront'&&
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
    select o.id,o.order_number reference,o.type,o.total,o.delivery_fee,o.created_at,o.status,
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
  res.json({user:{name:admin?'Administrator':customer.full_name,email,role:admin?'admin':'customer'}})
})
export default router
