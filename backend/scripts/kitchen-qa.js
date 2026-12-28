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
  p.setDefaultTimeout(18000)
  p.on('pageerror',e=>console.error('Page error',e.message))
  await context.route(base+'/**',r=>{
    const path=new URL(r.request().url()).pathname
    const file=/^\/[\w.\/-]+\.(css|js|woff2?|svg|jpg|png)$/.test(path)?path:'/index.html'
    return r.fulfill({path:'../frontend/dist'+file})
  })
  await context.route(base+'/api/**',async r=>{
    const u=new URL(r.request().url())
    const response=await r.fetch({url:root+u.pathname+u.search})
    if(response.status()>=400)console.log(u.pathname,response.status())
    await r.fulfill({response})
  })
  await p.goto(base+path)
  return p
}

process.env.PAYSTACK_SECRET_KEY='sk_test_fixture'
const headers={'X-Clutch':'storefront'}
const path=root+'/api/'
const post=(p,url,data)=>p.request.post(path+url,{headers,data})
const status=async p=>(await (await p.request.get(path+'storefront')).json()).kitchen
try{
 await client.query('create temporary table settings on commit drop as select key,value from public.settings')
 const {rows:[item]}=await client.query('select id,price,options from products where is_available order by id limit 1')
 const order={customer:'Test Guest',email:'guest@example.invalid',phone:'08000000000',delivery:false,items:[{id:item.id,choice:item.options?.choices?.[0]||'Regular',quantity:1,extras:[]}],expected:Number(item.price)}
 for(const width of [390,1440]){
   const initial={revision:0,automatic:false,paused:false,minutes:null,days:Array(7).fill(['08:00','21:00'])}
   await pool.query("update pg_temp.settings set value=$1 where key='kitchen_availability'",[JSON.stringify(initial)])
   const p=await page(width,'/admin')
   assert.equal((await post(p,'admin/kitchen',initial)).status(),401)
   await fill(p,owner)
   await btn(p,'Sign in').click()
   await btn(p,'Hours & prep').click()
   await p.locator('.k-estimate input').fill('35')
   await btn(p,'Save hours & prep').click()
   await p.getByText('Kitchen settings saved.').waitFor()
   assert.equal((await status(p)).minutes,35)
   assert.equal((await post(p,'admin/kitchen',initial)).status(),409)
   assert.equal((await post(p,'admin/kitchen',{...initial,minutes:300})).status(),400)
   const res=await post(p,'orders',order)
   assert.equal(res.status(),201)
   const {reference}=await res.json()
   const shop=await page(width,'/menu')
   await shop.locator('.dishes article button:not(.save-heart)').first().click()
   await shop.locator('.order-row .confirm').click()
   await shop.locator('.cart-drawer[open]').waitFor()
   await shop.goto(base+'/checkout')
   await shop.locator('aside .k-status').getByText(/35 min/).waitFor()
   await btn(p,'Pause orders').click()
   await btn(p,'Resume orders').waitFor()
   assert.equal((await status(p)).accepting,false)
   for(const url of ['orders','payments/initialize'])assert.equal((await post(shop,url,order)).status(),423)
   assert.equal((await post(shop,'orders/'+reference+'/proof',{})).status(),200)
   assert.equal((await shop.request.get(path+'orders/'+reference)).status(),200)
   await shop.evaluate(()=>window.dispatchEvent(new Event('focus')))
   await shop.locator('button[form=details]:disabled').waitFor()
   await btn(p,'Resume orders').click()
   await btn(p,'Pause orders').waitFor()
   await shop.evaluate(()=>window.dispatchEvent(new Event('focus')))
   await shop.locator('button[form=details]:enabled').waitFor()
   await p.locator('.k-auto input').check()
   await btn(p,'Monday closes AM').click()
   assert.equal(await btn(p,'Monday closes AM').getAttribute('aria-pressed'),'true')
   await btn(p,'Monday closes PM').click()
   await btn(p,'Save hours & prep').click()
   await p.getByText('Kitchen settings saved.').waitFor()
   assert.equal((await status(p)).hours,'Every day 8:00 AM – 9:00 PM')
   await shop.evaluate(()=>window.dispatchEvent(new Event('focus')))
   await shop.locator('aside .k-daily').filter({hasText:'8:00 AM'}).filter({hasText:'9:00 PM'}).waitFor()
   for(const mode of ['light','dark']){
     if(mode==='dark')await btn(p,'Dark mode').click()
     const panel=p.locator('.k-control')
     await p.waitForTimeout(500)
     assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
     if(process.env.CK_PREVIEWS)await panel.screenshot({path:process.env.CK_PREVIEWS+'/Kitchen-'+width+'-'+mode+'.jpg'})
     console.log(width,mode,'passed')
   }
   await Promise.all([shop,p].map(page=>page.context().unrouteAll({behavior:'wait'})))
   await shop.context().close()
   await p.context().close()
 }
}finally{
 await Promise.all(browser.contexts().map(c=>c.unrouteAll({behavior:'wait'})))
 await browser.close()
 server.close()
 await pending
 await client.query('rollback')
 client.release()
 await pool.end()
 console.log('Rolled back kitchen fixtures')
}
