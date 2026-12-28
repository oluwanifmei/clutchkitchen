import {channel} from 'node:diagnostics_channel'
import {remove} from '../lib/media.js'
const files=[]
channel('ck.media.upload').subscribe(entry=>files.push(entry))
import {createRequire} from 'node:module'
import bcrypt from 'bcryptjs'
import assert from 'node:assert/strict'
import {server} from '../server.js'
import {database} from '../lib/db.js'
const {chromium}=createRequire(import.meta.url)('playwright')
const owner={email:'admin@example.invalid',password:crypto.randomUUID()}
delete process.env.RESEND_API_KEY
delete process.env.CLOUDINARY_CLOUD_NAME
const base='http://127.0.0.1:5173'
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
const browser=await chromium.launch({channel:'msedge'})
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const fill=async(p,data)=>{for(const [k,v] of Object.entries(data))await p.locator('[name='+k+']').fill(v)}
async function page(width,path){
  const context=await browser.newContext({viewport:{width,height:900}})
  const p=await context.newPage()
  p.setDefaultTimeout(75000)
  p.on('pageerror',e=>console.error('Page error',e.message))
  await context.route(base+'/**',r=>{
    const path=new URL(r.request().url()).pathname
    const file=/^\/[\w.\/-]+\.(css|js|woff2?|svg|jpg|png)$/.test(path)?path:'/index.html'
    return r.fulfill({path:'../frontend/dist'+file})
  })
  await context.route(base+'/api/**',async r=>{
    const u=new URL(r.request().url())
    const response=await r.fetch({timeout:65000,url:root+u.pathname+u.search})
    if(response.status()>=400)console.log(u.pathname,response.status())
    await r.fulfill({response})
  })
  await p.goto(base+path)
  return p
}

try{
 await pool.query('create temporary table settings on commit drop as select key,value from public.settings')
 await pool.query("update pg_temp.settings set value=$1 where key='kitchen_availability'",[JSON.stringify({revision:0,automatic:false,paused:false,minutes:null,days:Array(7).fill(null)})])
 const {readBankDetails}=await import('../lib/payments.js')
 const bank=await readBankDetails()
 assert(bank.ready,'Configure bank details before testing')
 for(const width of (process.argv.includes('--desktop')?[1440]:process.argv.includes('--tablet')?[820]:[390,820,1440])){
 console.log('Testing',width)
 if(process.argv.includes('--history')){
   const p=await page(width,'/orders')
   const credentials={email:crypto.randomUUID()+'@example.invalid',password:crypto.randomUUID()}
   assert.equal((await p.request.get(root+'/api/account/orders')).status(),401)
   await p.locator('.account-open').click()
   await btn(p,'Create account').click()
   await fill(p,{name:'Test Guest',...credentials})
   await btn(p,'Create account').click()
   await p.locator('.account-dialog a[href="/orders"]').click()
   await p.waitForSelector('.history-empty')
   await p.goto(base+'/menu')
   await p.locator('.dishes article button:not(.save-heart)').first().click()
   await btn(p,'Increase quantity').click()
   await p.locator('dialog .confirm').click()
   await p.locator('.bag-cta').click()
   await btn(p,'Pickup').click()
   await p.waitForFunction(()=>document.querySelector('[name=customer]')?.value==='Test Guest')
   await fill(p,{phone:'08012345678'})
   await btn(p,'Place order & view bank details').click()
   await p.waitForSelector('.pay-card')
   const ref=new URL(p.url()).searchParams.get('payment')
   await p.goto(base+'/orders')
   await p.waitForSelector('.history-card')
   await btn(p,'Active').click()
   assert.equal(await p.locator('.history-card').count(),1)
   assert.equal((await p.locator('.history-card a').first().getAttribute('href')),'/track?payment='+ref)
   const {rows:[product]}=await client.query("select i.product_id id,i.unit_price price from order_items i join orders o on o.id=i.order_id where o.order_number=$1",[ref])
   await client.query("update orders set status='completed',payment_status='paid' where order_number=$1",[ref])
   await client.query('update products set price=price+100 where id=$1',[product.id])
   await p.reload()
   await btn(p,'Past').click()
   await btn(p,'Order again').waitFor()
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.waitForTimeout(600)
   if(process.env.CK_PREVIEWS)await p.screenshot({path:process.env.CK_PREVIEWS+'/History-'+width+'.jpg',quality:92})
   await btn(p,'Order again').click()
   await p.waitForSelector('.bag-cta')
   assert.equal(await p.locator('.bag-grand b').innerText(),'₦'+((product.price+100)*2).toLocaleString('en-NG'))
   await p.locator('.cart-close').click()
   await btn(p,'Order again').click()
   await p.waitForSelector('.bag-cta')
   assert.equal(await p.locator('.bag-grand b').innerText(),'₦'+((product.price+100)*4).toLocaleString('en-NG'))
   await p.locator('.cart-close').click()
   await client.query('update products set is_available=false where id=$1',[product.id])
   await btn(p,'Order again').click()
   await p.locator('.history-card').getByText(/unavailable/).first().waitFor()
   assert.equal(await p.locator('.cart-drawer[open]').count(),0)
   await client.query('update products set is_available=true,price=$2 where id=$1',[product.id,product.price])
   await p.locator('.account-open').click()
   await btn(p,'Sign out').click()
   await p.waitForURL(base+'/')
   await p.locator('.account-open').click()
   await btn(p,'Create account').click()
   await fill(p,{name:'Other Guest',email:crypto.randomUUID()+'@example.invalid',password:crypto.randomUUID()})
   await btn(p,'Create account').click()
   await p.locator('.account-dialog a[href="/orders"]').click()
   await p.waitForSelector('.history-empty')
   assert.equal(await p.locator('.history-card').count(),0)
   console.log(width,'Account privacy, tracking, current prices, quantities, merging and unavailable products passed')
   await p.context().unrouteAll({behavior:'wait'})
   await p.context().close()
   continue
 }
 const a=await page(width,'/admin')
 await fill(a,owner)
 await btn(a,'Sign in').click()
 const tab=async name=>{
   await a.locator('.mobile-sections:visible, .tabs:visible').first().waitFor()
   if(await a.locator('.mobile-sections').isVisible())return a.locator('.mobile-sections').selectOption({label:name})
   return a.locator('.tabs button').filter({hasText:name}).click()
 }
 await tab('Business info')
 const newFee=width===390?1550:1650
 await a.locator('[name=Bodija]').fill(String(newFee))
 const updated=a.waitForResponse(r=>r.url().endsWith('/admin/delivery-fees'))
 await btn(a,'Save delivery fees').click()
 assert.equal((await updated).status(),200)
 await a.getByText('Saved to the storefront.',{exact:true}).first().waitFor()
 await tab('Menu')
 await a.locator('.record').filter({hasText:'Available'}).first().click()
 await a.locator('input[type=file]').setInputFiles('../frontend/public/10.jpg')
 await a.waitForSelector('[alt="Selected image preview"]')
 await btn(a,'Save changes').click()
 await a.waitForSelector('dialog[open]',{state:'hidden'})
 await a.waitForSelector('.record img[src^="/api/menu-images/"]')
 const p=await page(width,'/')
 for(const path of ['/','/about','/catering','/menu']){
   if(path!=='/')await p.goto(base+path)
   await p.waitForSelector('main')
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' exceeds viewport')
 }
 await p.locator('.dishes img[src^="/api/menu-images/"]').first().evaluate(img=>{img.loading='eager';return img.decode()})
 console.log('Saved photo decoded in storefront')
 await p.locator('.dishes article button:not(.save-heart)').first().click()
 await btn(p,'Increase quantity').click()
 await p.locator('dialog .confirm').click()
 await p.locator('.bag-cta').click()
 await btn(p,'Bank transfer').click()
 const areas={'UI':800,'Within Agbowo':800,'Bodija':newFee,'Ojoo':1500,'Ajibode':1500,'Dugbe':2200}
 for(const [area,fee] of Object.entries(areas)){
   await p.locator('.zone-fields select').selectOption(area)
   assert((await p.locator('aside .bill').filter({hasText:'Delivery fee'}).innerText()).includes(fee.toLocaleString('en-NG')))
 }
 console.log(width,'Six delivery areas and owner fee change passed')
 if(width===390)await btn(p,'Pickup').click()
 else{
   await p.locator('.zone-fields select').selectOption('Bodija')
   await fill(p,{address:'Test address'})
 }
 await fill(p,{customer:'Order QA',phone:'08012345678'})
 const sent=p.waitForRequest(r=>r.url()===base+'/api/orders'&&r.method()==='POST')
 await btn(p,'Place order & view bank details').click()
 await p.getByText(bank.account_number,{exact:true}).waitFor()
 for(const value of [bank.bank_name,bank.account_name])await p.getByText(value,{exact:true}).first().waitFor()
 const ref=new URL(p.url()).searchParams.get('payment')
 const retry=(await sent).postDataJSON()
 assert(retry.checkoutKey)
 const repeated=await p.request.post(root+'/api/orders',{data:retry})
 assert.equal((await repeated.json()).reference,ref)
 assert.equal((await p.request.post(root+'/api/orders',{data:{...retry,notes:'changed'}})).status(),409)
 assert.match(await p.locator('.order-lines').innerText(),/2 ×/)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'tracking exceeds viewport')
 const status=async()=> (await fetch(root+'/api/orders/'+ref)).json()
 const order=await status()
 assert.equal(Number(order.total),2*order.lines[0].price+Number(order.delivery_fee))
 assert.equal(order.delivery_area,width===390?null:'Bodija')
 assert.equal(Number(order.delivery_fee),width===390?0:newFee)
 assert.equal(order.type,width===390?'pickup':'delivery')
 assert.equal(order.payment_status,'awaiting_payment')
 console.log('Checkout, bank details and order totals passed',order.type)

 const file=p.locator('input[type=file]')
 await file.setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('test')})
 await p.waitForSelector('.image-picker [role=alert]')
 await file.setInputFiles('../frontend/public/clutch-kitchen.png')
 await btn(p,'Send screenshot').click()
 await p.getByText('Payment notice received.',{exact:true}).waitFor()
 assert.equal((await fetch(root+'/api/admin/proofs/'+ref)).status,401)
 const result=await (await fetch(root+'/api/orders/'+ref)).json()
 assert.equal(result.payment_status,'proof_uploaded')
 assert(!('payment_proof_url' in result))
 await a.reload()
 await tab('Orders')
 await a.locator('.record').filter({hasText:ref}).click()
 await a.locator('.proof-photo').evaluate(img=>img.decode())
 assert.equal((await fetch(root+'/api/menu-images/'+(await client.query('select id from kitchen_images where order_id is not null limit 1')).rows[0].id)).status,404)
 console.log('Admin-only proof decoded and payment awaiting review')
 if(process.argv.includes('--resolutions')){
   const record=()=>a.locator('.record').filter({hasText:ref}).click()
   const saved=()=>a.waitForSelector('dialog[open]',{state:'hidden'})
   const verify=async(title,state)=>{
     await p.reload()
     await p.locator('.now h3').filter({hasText:title}).waitFor()
     const result=await status()
     assert.equal(result.payment_status,state)
     assert(!('refund_reference' in result))
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
     console.log(width,title)
   }
   const resolve=async(action,confirm,reason)=>{
     await btn(a,action).click()
     await a.locator('[name=reason]').fill(reason)
     if(action==='Record full refund'){
       await a.locator('[name=reference]').fill('TEST-PRIVATE')
       await a.locator('[name=returned]').check()
     }
     await btn(a,confirm).click()
     await saved()
   }
   await resolve('Reject payment proof','Request new receipt','Please show the transaction date')
   await p.locator('.now h3').filter({hasText:'New receipt needed'}).waitFor()
   assert.equal(await p.locator('.pay-card').count(),0)
   await file.setInputFiles('../frontend/public/clutch-kitchen.png')
   await btn(p,'Send screenshot').click()
   await p.getByText('Payment notice received.',{exact:true}).waitFor()
   await a.reload()
   await tab('Orders')
   await record()
   await a.locator('[name=received]').check()
   await btn(a,'Confirm payment').click()
   await saved()
   await verify('Order confirmed','paid')
   await record()
   await resolve('Cancel order','Confirm cancellation','Kitchen closed')
   await verify('Refund pending','refund_pending')
   await record()
   await resolve('Record full refund','Confirm refund record','Full payment returned')
   await verify('Full refund recorded','refunded')
   assert.equal((await status()).refund_reason,'Full payment returned')
   assert.equal((await status()).cancellation_reason,'Kitchen closed')
   await record()
   assert.equal(await btn(a,'Record full refund').count(),0)
   await a.locator('.proof-photo').evaluate(img=>img.decode())
   await Promise.all([a,p].map(page=>page.context().unrouteAll({behavior:'wait'})))
   await a.context().close()
   await p.context().close()
   continue
 }
 for(const [action,title] of [['Confirm payment','Order confirmed'],['Mark as Preparing','Preparing your food'],[width===390?'Mark as Ready for pickup':'Mark as Out for delivery',width===390?'Ready for pickup':'Out for delivery'],['Mark as Completed',width===390?'Picked up':'Delivered']]){
   if(action==='Confirm payment'){
     assert(await btn(a,action).isDisabled())
     await a.locator('[name=received]').check()
   }
   await btn(a,action).click()
   await a.waitForSelector('dialog[open]',{state:'hidden'})
   if(action!=='Confirm payment')await p.reload()
   await p.locator('.now h3').filter({hasText:title}).waitFor()
   assert.equal((await status()).payment_status,'paid')
   console.log(width,title)
   if(action!=='Mark as Completed')await a.locator('.record').filter({hasText:ref}).click()
 }
 await a.context().close()
 await p.context().close()
 }
}finally{
 await Promise.all(browser.contexts().map(c=>c.unrouteAll({behavior:'wait'})))
 await browser.close()
 server.close()
 await pending
 await client.query('rollback')
 client.release()
 await Promise.all(files.map(({bucket,file})=>remove(bucket,file)))
 await pool.end()
 console.log('Rolled back upload fixtures')
}
