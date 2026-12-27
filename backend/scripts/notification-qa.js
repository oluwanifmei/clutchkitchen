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
  await client.query('create temporary table settings on commit drop as select key,value from public.settings')
  await client.query("update pg_temp.settings set value=$1 where key='kitchen_availability'",[JSON.stringify({revision:0,automatic:false,paused:false,minutes:null,days:Array(7).fill(null)})])
  await client.query("update settings set value='owner@example.invalid' where key='owner_email'")
  await post('account/login',owner)
  const customer={email:'guest@example.invalid',phone:'08000000000',customer:'Test Guest'}
  const {rows:[item]}=await client.query('select id,price,options from products where is_available order by id limit 1')
  const orderData={...customer,delivery:false,items:[{id:item.id,choice:item.options?.choices?.[0]||'Regular',quantity:1,extras:[]}],expected:Number(item.price)}
  const rates=(await (await localFetch(root+'/api/storefront')).json()).fees
  const delivery={...orderData,delivery:true,zone:'UI',address:'QA road',expected:orderData.expected+rates.UI}
  await post('orders',{...delivery,zone:'Zone A'},400)
  await post('orders',{...delivery,address:' '},400)
  await post('orders',{...delivery,expected:orderData.expected-1},409)
  const before=await post('orders',{...delivery,email:''},201)
  const fees={...rates,UI:rates.UI+10}
  await post('admin/delivery-fees',{fees:{...fees,UI:-1},previous:rates},400)
  await post('admin/delivery-fees',{fees,previous:rates})
  await post('admin/delivery-fees',{fees,previous:rates},409)
  await post('orders',delivery,409)
  await pool.query("update pg_temp.settings set value='Synthetic' where key='account_name'")
  const tracked=await (await localFetch(root+'/api/orders/'+before.reference)).json()
  assert.equal(tracked.delivery_area,'UI')
  assert.equal(tracked.delivery_fee,rates.UI)
  assert.equal(tracked.bank.account_name,before.bank.account_name)
  assert(!('transfer_recipient' in tracked))
  await pool.query("update pg_temp.settings set value=$1 where key='account_name'",[before.bank.account_name])
  await pending
  messages.length=0
  console.log('Original rate and recipient retained. Invalid area, stale fee and empty address rejected.')
  const {reference:id}=await post('orders',orderData,201)
  await post('orders/'+id+'/proof',{})
  const confirm={id,version:1,amount:orderData.expected,received:true}
  await post('admin/orders/confirm-payment',{...confirm,received:false},400)
  await post('admin/orders/confirm-payment',{...confirm,version:0},409)
  await post('admin/orders/confirm-payment',{...confirm,amount:1},409)
  await post('admin/orders/confirm-payment',confirm)
  await post('admin/orders/confirm-payment',confirm,409)
  for(const step of [2,3,4])await post('admin/orders',{id,step})
  const pkg={name:'Test '+crypto.randomUUID(),guests:10,guests_max:25,available:true,price:30000,description:'Fixture'}
  await post('admin/packages',{...pkg,guests_max:9},400)
  await post('admin/packages',pkg)
  const storefront=await (await localFetch(root+'/api/storefront')).json()
  const published=storefront.packages.find(p=>p.name===pkg.name)
  assert.equal(published.guests_max,25)
  assert.equal(published.price,30000)
  const enquiry={Name:customer.customer,Email:customer.email,Phone:customer.phone,Location:'Test',Guests:'25',Date:'2035-01-01',Event:'Test',Package:pkg.name,Notes:'Sample'}
  for(const Guests of ['9','26'])await post('catering-requests',{...enquiry,Guests},409)
  const event=await post('catering-requests',enquiry,201)
  const quote={id:Number(event.reference.slice(3)),status:'Quoted',quote:'45000',notes:'staff only'}
  await post('admin/catering',quote)
  await post('admin/catering',quote)
  await pending
  const guest=messages.filter(m=>m.to[0]===customer.email)
  assert.equal(guest.length,7)
  assert(messages.every(m=>m.html.includes('CLUTCH')&&m.from==='Clutch Kitchen <kitchen@example.invalid>'))
  assert(guest[0].html.includes('/track?payment='+id))
  assert.equal(messages.filter(m=>m.to[0]==='owner@example.invalid').length,3)
  assert(guest[0].text.includes('/track?payment='+id))
  assert(!JSON.stringify(messages).includes('staff only'))
  assert(guest.some(m=>m.text.includes('45,000')))
  console.log('Passed: 7 customer emails, 3 owner alerts, no duplicate confirmation or quote, private notes excluded')
  const endpoint='admin/orders/resolve'
  const refund={id,action:'refund',expectedStatus:'completed',expectedPayment:'paid',version:1,reason:'Returned',reference:'PRIVATE-TEST',returned:true}
  const ownerCookie=cookie
  cookie=''
  await post(endpoint,refund,401)
  cookie=ownerCookie
  await post(endpoint,{...refund,returned:false},400)
  await post(endpoint,{...refund,action:'cancel'},409)
  await post(endpoint,refund)
  await post(endpoint,refund,409)
  const {reference:unpaid}=await post('orders',orderData,201)
  const cancel={id:unpaid,action:'cancel',expectedStatus:'received',expectedPayment:'awaiting_payment',version:0,reason:'Out of stock'}
  await post(endpoint,{...cancel,reason:' '},400)
  await post(endpoint,cancel)
  await post('admin/orders/confirm-payment',{...confirm,id:unpaid,version:0},409)
  await post('orders/'+unpaid+'/proof',{},409)
  const result=await (await localFetch(root+'/api/orders/'+unpaid)).json()
  assert.equal(result.status,'cancelled')
  assert(!result.bank)
  assert(!JSON.stringify(messages).includes('PRIVATE-TEST'))
  console.log('Passed: unauthorized action, unpaid cancellation, completed refund, duplicate and stale payment protections')
}finally{
  server.close()
  await pending
  await client.query('rollback')
  client.release()
  await pool.end()
  console.log('Rolled back test data')
}
