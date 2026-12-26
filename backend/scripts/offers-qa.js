import {createRequire} from 'node:module'
import bcrypt from 'bcryptjs'
import assert from 'node:assert/strict'
import {server} from '../server.js'
import {database} from '../lib/db.js'
delete process.env.GMAIL_APP_PASSWORD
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
 await client.query('create temporary table kitchen_offers (like public.kitchen_offers including all) on commit drop')
 const {rows:products}=await client.query("select id,price,options from products where is_available order by price desc limit 2")
 const subtotal=products[0].price+products[1].price
 const items=products.map(p=>({id:p.id,choice:p.options.choices[0],quantity:1,extras:[]}))
 const baseOffer={starts:'2026-01-01',ends:'2099-12-31',enabled:true,minimum:0,percent:false}
 const order={customer:'Test Guest',email:'guest@example.invalid',phone:'08000000000',delivery:true,zone:'Zone A',address:'Test street',items,expected:subtotal+800-500,code:'VIP500'}
 await pool.query("update pg_temp.settings set value=$1 where key='kitchen_availability'",[JSON.stringify({revision:0,automatic:false,paused:false,minutes:null,days:Array(7).fill(null)})])
 for(const width of [390,1440]){
   await pool.query('delete from pg_temp.kitchen_offers')
   const p=await page(width,'/admin')
   const update=async(data,expected=200)=>assert.equal((await post(p,'admin/offers',data)).status(),expected)
   await update({},401)
   await fill(p,owner)
   await btn(p,'Sign in').click()
   await p.locator('.ad-top').waitFor()
   const tab=async(name,index)=>width===390?await p.locator('.mobile-sections').selectOption(String(index)):await btn(p,name).click()
   await tab('Offers',9)
   await btn(p,'New offer').click()
   await p.getByLabel('Offer name').fill('Kitchen special')
   await p.getByLabel('Discount (%)').fill('1')
   await p.getByLabel('Enable on selected dates').check()
   await btn(p,'Save offer').click()
   await p.getByText('Offers updated.').waitFor()
   await update({...baseOffer,kind:'code',title:'VIP savings',code:'VIP500',amount:500})
   await update({...baseOffer,kind:'code',title:'Expired',code:'OLD',amount:900,starts:'2020-01-01',ends:'2020-02-01'})
   await update({...baseOffer,kind:'combo',title:'Duo',first_id:products[0].id,second_id:products[1].id,amount:subtotal-300})
   await update({...baseOffer,kind:'combo',title:'Bad',first_id:products[0].id,second_id:products[0].id,amount:100},400)
   const shop=await page(width,'/menu')
   const snapshot=await (await shop.request.get(path+'storefront')).json()
   assert.equal(snapshot.offers.length,2)
   assert.ok(!JSON.stringify(snapshot).includes('VIP500'))
   const snap=async(loc,name)=>{
     await loc.waitFor()
     await shop.waitForTimeout(450)
     assert.ok(await loc.evaluate(el=>el.scrollWidth<=el.clientWidth+2))
     if(process.env.CK_PREVIEWS)await loc.screenshot({path:process.env.CK_PREVIEWS+'/'+name+'-'+width+'.jpg'})
   }
   await p.reload()
   await p.locator('.ad-top').waitFor()
   await tab('Offers',9)
   await snap(p.locator('.offer-manager'),'ManageLight')
   await snap(shop.locator('.deals'),'OffersLight')
   await btn(p,'Dark mode').click()
   await btn(shop,'Dark mode').click()
   await snap(p.locator('.offer-manager'),'ManageDark')
   await snap(shop.locator('.deals'),'OffersDark')
   await p.locator('.deal-record').filter({hasText:'VIP500'}).getByText('Edit',{exact:true}).click()
   await p.getByLabel('Private code').fill('VIP500')
   await btn(p,'Save offer').click()
   await p.getByText('Offers updated.').waitFor()
   await p.locator('.deal-record').filter({hasText:'Duo'}).getByText('Edit',{exact:true}).click()
   await snap(p.locator('.offer-manager'),'ComboEditor')
   await btn(p,'Save offer').click()
   await p.getByText('Offers updated.').waitFor()
   await tab('Menu',3)
   await snap(p.locator('.record').first(),'MenuDark')
   await p.locator('.record').first().click()
   await p.locator('dialog[open]').first().waitFor()
   await p.keyboard.press('Escape')
   await btn(shop,'Add combo').click()
   await shop.locator('.bag-summary .deal-saving').getByText('Duo').waitFor()
   await shop.goto(base+'/checkout')
   await shop.locator('aside .deal-saving').getByText('Duo').waitFor()
   await shop.locator('#offer-code').fill('old')
   await btn(shop,'Apply').click()
   await shop.getByText(/Code not applied/).waitFor()
   await shop.locator('#offer-code').fill('vip500')
   await btn(shop,'Apply').click()
   await shop.getByText('VIP500 applied').waitFor()
   await shop.locator('aside .deal-saving').getByText('VIP savings').waitFor()
   assert.equal((await post(shop,'orders',{...order,expected:1})).status(),409)
   const res=await post(shop,'orders',order)
   assert.equal(res.status(),201)
   const {reference}=await res.json()
   const receipt=await (await shop.request.get(path+'orders/'+reference)).json()
   assert.equal(receipt.total,order.expected)
   assert.equal(receipt.discount,500)
   assert.equal(receipt.delivery_fee,800)
   const {rows:[code]}=await pool.query("select id from kitchen_offers where code='VIP500'")
   await update({id:code.id,action:'toggle',enabled:false})
   assert.equal((await post(shop,'orders',order)).status(),409)
   await update({id:code.id,action:'delete'})
   await shop.goto(base+'/track?payment='+reference)
   await shop.locator('.order-lines').getByText('VIP savings').waitFor()
   await shop.context().close()
   await p.context().close()
   console.log(width,'offers, themes, private codes, checkout, tracking and stale price rejection passed')
 }
}finally{
 await Promise.all(browser.contexts().map(c=>c.unrouteAll({behavior:'wait'})))
 await browser.close()
 server.close()
 await pending
 await client.query('rollback')
 client.release()
 await pool.end()
 console.log('Rolled back offer fixtures')
}
