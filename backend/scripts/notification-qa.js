import bcrypt from 'bcryptjs'
import assert from 'node:assert/strict'
import {server} from '../server.js'
import {database} from '../lib/db.js'

const owner={email:'admin@example.invalid',password:crypto.randomUUID()}
process.env.RESEND_API_KEY='fake'
process.env.EMAIL_FROM='kitchen@example.invalid'
process.env.FRONTEND_URL='https://example.invalid'
delete process.env.CLOUDINARY_CLOUD_NAME

const pool=database()
const client=await pool.connect()
await client.query('begin')
// Temporary fixtures on the test connection only. Production administrators are never modified.
await client.query('create temporary table admins(id integer primary key,email text,password_hash text,session_version integer) on commit drop')
await client.query('create temporary table account_sessions (like public.account_sessions including constraints) on commit drop')
await client.query('insert into pg_temp.admins values(1,$1,$2,0)',[owner.email,await bcrypt.hash(owner.password,12)])
// Run the real Express handlers on one connection. No test writes are committed.
let pending=Promise.resolve()
const nested={begin:'savepoint checkout',commit:'release savepoint checkout',rollback:'rollback to savepoint checkout'}
pool.connect=async()=>({query:pool.query,release(){}})
pool.query=(...args)=>{
  args[0]=nested[args[0]]||args[0]
  const run=pending.then(()=>client.query(...args))
  pending=run.catch(e=>console.log(e.message))
  return run
}
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const root='http://127.0.0.1:'+server.address().port
const messages=[]
const localFetch=global.fetch
global.fetch=async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails')
  messages.push(JSON.parse(options.body))
  return Response.json({id:'mock'})
}
let cookie=''
async function post(path,data,status=200){
  const r=await localFetch(root+'/api/'+path,{method:'POST',headers:{'X-Clutch':'storefront','Content-Type':'application/json',cookie},body:JSON.stringify(data)})
  if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
  assert.equal(r.status,status,path)
  if(r.ok)return r.json()
}
try{
  await client.query("update settings set value='owner@example.invalid' where key='owner_email'")
  await post('account/login',owner)
  const customer={email:'guest@example.invalid',phone:'08000000000',customer:'Test Guest'}
  const {rows:[item]}=await client.query('select id,price,options from products where is_available order by id limit 1')
  const {reference:id}=await post('orders',{...customer,delivery:false,items:[{id:item.id,choice:item.options?.choices?.[0]||'Regular',quantity:1,extras:[]}],expected:Number(item.price)},201)
  await post('orders/'+id+'/proof',{})
  await post('admin/orders/confirm-payment',{id})
  await post('admin/orders/confirm-payment',{id},409)
  for(const step of [2,3,4])await post('admin/orders',{id,step})
  const event=await post('catering-requests',{Name:customer.customer,Email:customer.email,Phone:customer.phone,Location:'Test',Guests:'25',Date:'2035-01-01',Event:'Test',Package:'Build your own',Notes:'Sample'},201)
  const quote={id:Number(event.reference.slice(3)),status:'Quoted',quote:'45000',notes:'staff only'}
  await post('admin/catering',quote)
  await post('admin/catering',quote)
  await pending
  const guest=messages.filter(m=>m.to[0]===customer.email)
  assert.equal(guest.length,7)
  assert.equal(messages.filter(m=>m.to[0]==='owner@example.invalid').length,3)
  assert(guest[0].text.includes('/track?payment='+id))
  assert(!JSON.stringify(messages).includes('staff only'))
  assert(guest.some(m=>m.text.includes('45,000')))
  console.log('Passed: 7 customer emails, 3 owner alerts, no duplicate confirmation or quote, private notes excluded')
}finally{
  server.close()
  await pending
  await client.query('rollback')
  client.release()
  await pool.end()
  console.log('Rolled back test data')
}
