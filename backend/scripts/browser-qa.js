import {server} from '../server.js'
delete process.env.RESEND_API_KEY
import {createHmac,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {database} from '../lib/db.js'
// Keep real API writes private to this test transaction, including checkout's nested transaction.
const pool=database()
const client=await pool.connect()
await client.query('begin')
const nested={begin:'savepoint checkout',commit:'release savepoint checkout',rollback:'rollback to savepoint checkout'}
let pending=Promise.resolve()
pool.query=(sql,...params)=>{
  const result=pending.then(()=>client.query(nested[sql]||sql,...params))
  pending=result.catch(()=>{})
  return result
}
pool.connect=async()=>({query:pool.query,release(){}})
const run='QA-'+randomUUID()
console.log('Synthetic fixture:',run)
const original=global.fetch
const admin=JSON.parse((await import('node:fs')).readFileSync(0,'utf8').replace(/^\uFEFF/,''))
process.env.PAYSTACK_SECRET_KEY='sk_test_local_fixture'
process.env.PAYSTACK_WEBHOOK_SECRET=''
let charge
global.fetch=async(url,options)=>{
  if(!url.startsWith('https://api.paystack.co/'))return original(url,options)
  if(url.endsWith('/initialize')){
    charge=JSON.parse(options.body)
    return Response.json({status:true,data:{authorization_url:'https://checkout.paystack.com/test'}})
  }
  return Response.json({status:true,data:{...charge,status:'success',domain:'test'}})
}
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const root='http://127.0.0.1:'+server.address().port+'/api/'
let token=''
async function request(path,data,status=200,headers={}){
  const result=await fetch(root+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:data?JSON.stringify(data):undefined})
  assert.equal(result.status,status,path+' HTTP '+result.status)
  return result.headers.get('content-type')?.includes('json')?result.json():null
}
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const b=await chromium.launch({channel:'msedge'})
const base='http://127.0.0.1:5173'
let context
try{
 for(const width of [1440,390]){
  context=await b.newContext({viewport:{width,height:900}})
  context.setDefaultTimeout(30000)
  await context.route(base+'/api/**',async route=>{
    const result=await route.fetch({url:root+route.request().url().split('/api/')[1]})
    if(!result.ok())console.log(route.request().url(),result.status())
    await route.fulfill({response:result})
  })
  await context.route('https://checkout.paystack.com/**',async route=>{
    const event={event:'charge.success',data:{reference:charge.reference}}
    const signature=createHmac('sha512',process.env.PAYSTACK_SECRET_KEY).update(JSON.stringify(event)).digest('hex')
    await request('payments/webhook',event,200,{'x-paystack-signature':signature})
    await route.fulfill({status:302,headers:{location:charge.callback_url}})
  })
  const p=await context.newPage()
  p.on('pageerror',e=>console.log(e.message))
  p.on('framenavigated',f=>console.log(f.url().split('?')[0]))
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  await p.goto(base+'/menu')
  await click('Customize Chicken shawarma')
  await p.getByLabel('Extra sausage').check()
  await click('Increase quantity')
  await click('Add to bag · ₦8,000')
  await p.getByText('Checkout',{exact:true}).click()
  if(width===390)await click('Pickup')
  else{
    await p.locator('select').selectOption('Zone B')
    await p.locator('[name=address]').fill('Fixture')
  }
  for(const [k,v] of Object.entries({customer:run,phone:'08012345678',email:'fixture@example.invalid'}))await p.locator('[name='+k+']').fill(v)
  await click('Pay with Paystack (test)')
  await p.locator('.now h3').filter({hasText:'Order confirmed'}).waitFor()
  await p.waitForFunction(()=>!sessionStorage.getItem('ck-bag'))
  await p.waitForSelector('.timeline')
  assert.equal(charge.amount,width===390?800000:950000)
  console.log(width,'confirmed',charge.amount)
  const a=await context.newPage()
  await a.setViewportSize({width:width===390?1440:390,height:900})
  await a.goto(base+'/admin')
  await a.locator('[name=email]').fill(admin.email)
  await a.locator('[name=password]').fill(admin.password)
  await a.getByText('Sign in',{exact:true}).click()
  await a.waitForSelector('.metrics')
  for(const step of ['Preparing',width===390?'Ready for pickup':'Out for delivery','Completed']){
    await a.locator('.record').filter({hasText:charge.reference}).click()
    await a.getByText('Mark as '+step).click()
    await a.locator('dialog[open]').waitFor({state:'hidden'})
    const title=step==='Completed'?(width===390?'Picked up':'Delivered'):step
    await p.locator('.now h3').filter({hasText:title}).waitFor()
    console.log(width,title)
  }
  await a.getByText('Sign out').click()
  await a.waitForSelector('.account-open[aria-label="Sign in"]')
  await p.reload()
  await p.locator('.now h3').filter({hasText:width===390?'Picked up':'Delivered'}).waitFor()
  console.log('Fulfilment and logout OK',width)
  await context.unrouteAll({behavior:'wait'})
  await context.close()
  context=null
 }
}finally{await context?.unrouteAll({behavior:'ignoreErrors'});await b.close();server.close();await pending;await client.query('rollback');client.release();await pool.end();console.log('Rolled back test data')}
