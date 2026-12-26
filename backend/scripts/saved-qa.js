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
  p.setDefaultTimeout(15000)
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

const headers={'X-Clutch':'storefront'}
const api=root+'/api/account/'
const credentials=()=>({email:crypto.randomUUID()+'@example.invalid',password:crypto.randomUUID(),name:'Test Customer'})
try{
 const outsider=await browser.newContext()
 assert.equal((await outsider.request.get(api+'saved/addresses')).status(),401)
 assert.equal((await outsider.request.post(api+'register',{headers,data:credentials()})).status(),200)
 for(const width of [390,1440]){
   const p=await page(width,'/menu')
   const click=name=>btn(p,name).click()
   const saved=api+'saved/'
   await p.locator('.save-heart').first().click()
   await click('Create account')
   await fill(p,credentials())
   await click('Create account')
   await click('Saved addresses')
   await click('Add address')
   const book=p.locator('.address-book[open]')
   await book.locator('[name=label]').fill('Home')
   await book.locator('[name=address]').fill('12 Test Street, Agbowo')
   await book.locator('select').selectOption('Zone A')
   await click('Save address')
   await click('Edit Home')
   await book.locator('select').selectOption('Zone B')
   await click('Save address')
   await book.locator('.address-row').waitFor()
   const {addresses}=await (await p.request.get(saved+'addresses')).json()
   assert.equal(addresses[0].zone,'Zone B')
   assert.deepEqual((await (await outsider.request.get(saved+'addresses')).json()).addresses,[])
   for(const action of ['edit','delete']){
     const response=await outsider.request.post(saved+'addresses',{headers,data:{...addresses[0],action}})
     assert.equal(response.status(),404)
   }
   assert.equal((await p.request.post(saved+'addresses',{headers,data:{...addresses[0],zone:'Zone X',action:'add'}})).status(),400)
   await click('Close addresses')
   await click('Close account')
   await p.locator('.save-heart').first().click()
   await p.locator('.save-heart[aria-pressed=true]').waitFor()
   assert.deepEqual((await (await outsider.request.get(saved+'favourites')).json()).ids,[])
   await p.reload()
   await p.locator('.save-heart[aria-pressed=true]').waitFor()
   await p.locator('.account-open').click()
   await p.getByText('My favourites',{exact:true}).click()
   await p.locator('.save-heart[aria-pressed=true]').waitFor()
   await p.locator('.menu-categories button[aria-pressed=true]').filter({hasText:'Favourites'}).waitFor()
   assert.equal(await p.locator('.dishes article').count(),1)
   await p.locator('.dishes article button:not(.save-heart)').first().click()
   await p.locator('.order-row .confirm').click()
   await p.locator('.cart-drawer[open]').waitFor()
   await p.goto(base+'/checkout')
   for(const mode of ['light','dark']){
     if(mode==='dark')await click('Dark mode')
     await click('Choose a saved address')
     await btn(p,'Use address').waitFor()
     await p.waitForTimeout(400)
     assert.ok(await book.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
     if(process.env.CK_PREVIEWS)await p.screenshot({path:process.env.CK_PREVIEWS+'/Addresses-'+width+'-'+mode+'.jpg'})
     await click('Use address')
     assert.equal(await p.locator('.zone-fields input').inputValue(),addresses[0].address)
     assert.equal(await p.locator('.zone-fields select').inputValue(),'Zone B')
     assert.match(await p.locator('.bill').filter({hasText:'Delivery fee'}).innerText(),/1,500/)
     await click('Pickup')
     assert.equal(await p.locator('.zone-fields').count(),0)
     await click('Delivery')
     console.log(width,mode,'checkout passed')
   }
   await click('Choose a saved address')
   await click('Delete Home')
   await click('Remove')
   await book.locator('.address-empty').waitFor()
   await click('Close addresses')
   await p.goto(base+'/menu#favourites')
   await p.locator('.save-heart[aria-pressed=true]').waitFor()
   await p.locator('.menu-categories').scrollIntoViewIfNeeded()
   if(process.env.CK_PREVIEWS)await p.screenshot({path:process.env.CK_PREVIEWS+'/Favourites-'+width+'.jpg'})
   await p.locator('.save-heart').first().click()
   await p.locator('.no-results').waitFor()
   assert.deepEqual((await (await p.request.get(saved+'favourites')).json()).ids,[])
   await p.goto(base+'/')
   await p.locator('.save-heart').first().click()
   await p.locator('.save-heart[aria-pressed=true]').first().waitFor()
   await p.goto(base+'/menu#favourites')
   await p.locator('.save-heart[aria-pressed=true]').waitFor()
   assert.equal(await p.locator('.dishes article').count(),1)
   for(let i=0;i<6;i++){
     const response=await p.request.post(saved+'addresses',{headers,data:{action:'add',label:'Test '+i,address:'Test Street',zone:'Zone A'}})
     assert.equal(response.status(),i===5?409:200)
   }
   console.log(width,'favourites, deletion, capacity and isolation passed')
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
 console.log('Rolled back saved fixtures')
}
