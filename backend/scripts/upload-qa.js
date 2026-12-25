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
pool.query=(...args)=>{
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
  p.setDefaultTimeout(26000)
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

try{
 const ref='CK-'+crypto.randomUUID()
 await client.query(`with buyer as (insert into customers(name,phone) values('Upload QA','08000000000') returning id),
 purchase as (insert into orders(order_number,customer_id,type,total,status,payment_status,provider,payment_expires_at)
 select $1,id,'pickup',1500,'received','awaiting_payment','bank_transfer',now()+interval '30 minutes' from buyer returning id)
 insert into order_items(order_id,product_id,quantity,unit_price,product_name)
 select purchase.id,p.id,1,1500,p.name from purchase cross join products p where p.is_available limit 1`,[ref])
 const a=await page(1440,'/admin')
 await fill(a,owner)
 await btn(a,'Sign in').click()
 const tab=name=>a.locator('.tabs button').filter({hasText:name}).click()
 await tab('Menu')
 await a.locator('.record').filter({hasText:'Available'}).first().click()
 await a.locator('input[type=file]').setInputFiles('../frontend/public/10.jpg')
 await a.waitForSelector('[alt="Selected image preview"]')
 await btn(a,'Save changes').click()
 await a.waitForSelector('dialog[open]',{state:'hidden'})
 await a.waitForSelector('.record img[src^="/api/menu-images/"]')
 const p=await page(390,'/menu')
 await p.locator('.dishes img[src^="/api/menu-images/"]').first().evaluate(img=>{img.loading='eager';return img.decode()})
 console.log('Saved photo decoded in storefront')
 await p.goto(base+'/track?payment='+ref)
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
}finally{
 await browser.close()
 server.close()
 await pending
 await client.query('rollback')
 client.release()
 await pool.end()
 console.log('Rolled back upload fixtures')
}
