import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {server} from '../server.js'
delete process.env.RESEND_API_KEY
import {database} from '../lib/db.js'
const {chromium}=createRequire(import.meta.url)('playwright')
const owner=JSON.parse(readFileSync(0,'utf8').replace(/^\uFEFF/,''))
const base='http://127.0.0.1:5173'
const pool=database()
const client=await pool.connect()
await client.query('begin')
// Run the real Express handlers on one connection. No test writes are committed.
let pending=Promise.resolve()
pool.query=(...args)=>{
  const run=pending.then(()=>client.query(...args))
  pending=run.catch(()=>{})
  return run
}
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const root='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:'msedge'})
const assertText=async(locator,value)=>{await locator.filter({hasText:value}).first().waitFor()}
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const fill=async(p,data)=>{for(const [k,v] of Object.entries(data))await p.locator('[name='+k+']').fill(v)}
async function page(width,path){
  const p=await browser.newPage({viewport:{width,height:900}})
  p.setDefaultTimeout(26000)
  p.on('pageerror',e=>console.error('Page error',e.message))
  await p.route(base+'/api/**',async r=>{
    const u=new URL(r.request().url())
    const response=await r.fetch({url:root+u.pathname+u.search})
    await r.fulfill({response})
  })
  await p.goto(base+path)
  return p
}
try{
 const operations=process.argv.includes('--operations')
 if(operations){
   await client.query(`with buyer as (insert into customers(name,phone) values('QA operations','08000000000') returning id),
   purchase as (insert into orders(order_number,customer_id,type,total,status,payment_status,provider)
   select 'CK-qa-'||mode,id,mode,3500,'confirmed','paid','paystack_test' from buyer cross join (values('pickup'),('delivery')) types(mode) returning id)
   insert into order_items(order_id,product_id,quantity,unit_price,product_name)
   select id,2,1,3500,'QA dish' from purchase`)
   for(const width of [390,1440]){
     const event=await page(width,'/catering')
     await event.locator('.package a').first().click()
     await fill(event,{Name:'QA catering '+width,Phone:'08000000000',Location:'Test area',Event:'Test party',Date:'2035-05-01'})
     await event.locator('#quote form .cta').click()
     await btn(event,'Send request').click()
     await assertText(event.locator('[role=status]'),'Request received')
     await event.close()
   }
  }
 const a=await page(1440,'/admin')
 await fill(a,owner)
 await btn(a,'Sign in').click()
 await a.waitForSelector('.metrics')
 const tab=name=>a.locator('.tabs button').filter({hasText:name}).click()
 const edit=async name=>{await a.locator('.record').filter({hasText:name}).first().click()}
 const form=a.locator('dialog[open]')
 const save=async name=>{await btn(a,name).click();await form.waitFor({state:'hidden',timeout:8000})}
 for(const t of ['Orders','Payments','Products','Catering','Analytics','Packages','Business info','Overview']){
   await tab(t)
   assert.equal(await a.locator('.ad-top h1').textContent(),t)
 }
 console.log('All admin tabs and authentication passed')
 for(const width of [1440,390]){
   await a.setViewportSize({width,height:900})
   if(operations){
     const mode=width===390?'pickup':'delivery'
     await tab('Payments')
     await a.locator('[aria-label=Filter]').selectOption('Verified')
     await edit('CK-qa-'+mode)
     await assertText(form,'Payment verified')
     await a.keyboard.press('Escape')
     await tab('Orders')
     await a.locator('[aria-label=Search]').fill('CK-qa-'+mode)
     for(const next of ['Preparing',mode==='pickup'?'Ready for pickup':'Out for delivery','Completed']){
       await edit('CK-qa-'+mode)
       await save('Mark as '+next)
     }
     await tab('Analytics')
     await a.locator('[aria-label=Period]').selectOption('1')
     await assertText(a.locator('.rank'),'QA dish')
     assert.equal(await a.locator('.rank').filter({hasText:'QA dish'}).locator('b').textContent(),'2')
     await tab('Catering')
     const enquiry='QA catering '+(width===390?1440:390)
     await edit(enquiry)
     await fill(form,{quote:'45000',notes:'QA quote'})
     await form.locator('[name=status]').selectOption('Quoted')
     await save('Save changes')
     await assertText(a.locator('.record').filter({hasText:enquiry}),'Quoted')
     await tab('Products')
     const row=a.locator('.record').filter({hasText:'Chicken shawarma'}).first()
     await row.click()
     await form.getByRole('checkbox').uncheck()
     await save('Save changes')
     const get=async()=> (await (await fetch(root+'/api/storefront')).json()).products.some(p=>p.id===2)
     assert.equal(await get(),false)
     await row.click()
     await form.getByRole('checkbox').check()
     await save('Save changes')
     assert.equal(await get(),true)
     console.log(width,'verified payments, fulfilment, analytics, catering quote, disable and re-enable passed')
     continue
   }
   const [home,menu,events,checkout,contact]=await Promise.all(['/', '/menu','/catering','/menu','/about'].map(path=>page(width,path)))
   await home.waitForSelector('#about')
   await events.waitForSelector('.package')
   await menu.waitForSelector('.dishes article')
   const name='QA wrap '+width, pack='QA event '+width
   await tab('Business info')
   await fill(a,{story:'QA kitchen '+width,location:'QA address '+width,opening_hours:'09:00 – 18:00',service_areas:'QA area '+width,public_email:'qa@example.invalid',public_phone:'08010000000',public_whatsapp:'+234 801 000 0000'})
   await btn(a,'Save public details').click()
   await a.getByText('Saved to the storefront.').waitFor({timeout:6000})
   await tab('Products')
   await btn(a,'Add product').click()
   await fill(form,{name,price:'2300',desc:'A test dish',category:'Quality checks'})
   await form.locator('select').selectOption('/22.jpg')
   await save('Save changes')
   await tab('Packages')
   await btn(a,'Add package').click()
   await fill(form,{name:pack,description:'Office spread',guests:'40'})
   await save('Save package')
   const card=home.locator('#bestsellers article').filter({hasText:'Chicken shawarma'}).first()
   const dish=menu.locator('.dishes article').filter({hasText:name})
   const event=events.locator('.package').filter({hasText:pack})
   await Promise.all([assertText(contact.locator('#contact'),'QA address '+width),dish.waitFor(),event.waitFor(),btn(checkout,'Customize '+name).waitFor()])
   const about=home.locator('#about')
   for(const text of ['QA kitchen '+width,'QA address '+width,'09:00 – 18:00','QA area '+width])assert.ok((await about.innerText()).includes(text))
   assert.equal(await about.locator('a[href^="mailto:"]').getAttribute('href'),'mailto:qa@example.invalid')
   assert.equal(await about.locator('a[href^="tel:"]').getAttribute('href'),'tel:08010000000')
   assert.equal(await about.locator('a[href^="https://wa.me/"]').getAttribute('href'),'https://wa.me/2348010000000')
   assert.equal(await dish.locator('img').getAttribute('src'),'/22.jpg')
   await btn(menu,'Quality checks').click()
   await btn(checkout,'Customize '+name).click()
   await btn(checkout,'Increase quantity').click()
   await btn(checkout,'Add to bag · ₦4,600').click()
   await checkout.getByText('Checkout',{exact:true}).click()
   await checkout.locator('select').selectOption('Zone A')
   assert.equal(await checkout.locator('.grand b').textContent(),'₦5,400')
   await btn(checkout,'Pickup').click()
   await assertText(checkout.locator('#details p'),'QA address '+width)
   await event.locator('a').click()
   assert.equal(await events.locator('[name=Guests]').inputValue(),'40')
   console.log(width,'profile, links, creation, photos, categories, quantities, delivery fee and pickup passed')
   await tab('Products');await edit('Chicken shawarma');await fill(form,{price:'3950'});await save('Save changes');await edit(name)
   await fill(form,{price:'3150',desc:'Updated description'})
   await save('Save changes')
   await tab('Packages');await edit(pack)
   await fill(form,{guests:'65',description:'Updated spread'})
   await save('Save package')
   await Promise.all([assertText(card,'₦3,950'),assertText(dish,'₦3,150'),assertText(dish,'Updated description'),assertText(event,'Updated spread'),assertText(checkout.locator('.grand'),'₦6,300')])
   await event.locator('a').click()
   assert.equal(await events.locator('[name=Guests]').inputValue(),'65')
   console.log(width,'open pages updated price, totals and guest count')
   await edit(pack);await form.getByRole('checkbox').uncheck();await save('Save package')
   await tab('Products');await edit(name);await form.getByRole('checkbox').uncheck();await save('Save changes')
   await Promise.all([dish.waitFor({state:'detached'}),event.waitFor({state:'detached'}),checkout.locator('.empty').waitFor()])
   assert.equal(await events.locator('[name=Package]').inputValue(),'Build your own')
   for(const p of [a,home,menu,events,checkout,contact])assert.equal(await p.evaluate(()=>document.body.scrollWidth),width)
   console.log(width,'hide, bag removal, stale selection and layout passed')
   for(const p of [home,menu,events,checkout,contact])await p.close()
 }
 await btn(a,'Sign out').click()
 await a.waitForSelector('.account-open[aria-label="Sign in"]')
 console.log('Sign out passed')
}finally{
 await browser.close()
 server.close()
 await pending
 await client.query('rollback')
 client.release()
 await pool.end()
 console.log('Rolled back test data')
}

