import nodemailer from 'nodemailer'
import {createRequire} from 'node:module'
import bcrypt from 'bcryptjs'
import assert from 'node:assert/strict'
import {server} from '../server.js'
import {database} from '../lib/db.js'
const {chromium}=createRequire(import.meta.url)('playwright')
const owner={email:'admin@example.invalid',password:crypto.randomUUID()}
delete process.env.GMAIL_APP_PASSWORD
delete process.env.RESEND_API_KEY
delete process.env.CLOUDINARY_CLOUD_NAME
const base='http://127.0.0.1:5173'
const pool=database()
const client=await pool.connect()
await client.query('begin')
// Temporary fixtures on the test connection only. Production administrators are never modified.
await client.query('create temporary table admins(id integer primary key,email text,password_hash text,session_version integer,reset_digest text,reset_expires_at timestamptz) on commit drop')
await client.query('create temporary table account_sessions (like public.account_sessions including constraints) on commit drop')
await client.query('insert into pg_temp.admins(id,email,password_hash,session_version) values(1,$1,$2,0)',[owner.email,await bcrypt.hash(owner.password,12)])
await client.query('create temporary table customer_accounts(like public.customer_accounts including defaults including constraints) on commit drop')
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
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>console.error('Page error',e.message))
  await context.route(base+'/**',r=>{
    const path=new URL(r.request().url()).pathname
    const file=/^\/[\w.\/-]+\.(css|js|woff2?|svg|jpg|png)$/.test(path)?path:'/index.html'
    return r.fulfill({path:'../frontend/dist'+file})
  })
  await context.route(base+'/api/**',async r=>{
    const u=new URL(r.request().url())
    const response=await r.fetch({headers:{...r.request().headers(),origin:process.env.FRONTEND_URL},url:root+u.pathname+u.search})
    if(response.status()>=400)console.log(u.pathname,response.status())
    await r.fulfill({response})
  })
  await p.goto(base+path)
  return p
}

const inbox=[]
const request=global.fetch
global.fetch=async(url,options)=>{
 assert.equal(url,'https://api.resend.com/emails')
 inbox.push(JSON.parse(options.body))
 return new Response('{}')
}
process.env.FRONTEND_URL='https://example.invalid'
const post=(path,data)=>request(root+'/api/account/'+path,{method:'POST',headers:{'X-Clutch':'storefront','Content-Type':'application/json'},body:JSON.stringify(data)})
try{
 const customer={email:'buyer@example.invalid',password:crypto.randomUUID()}
 await pool.query("insert into pg_temp.customer_accounts(email,full_name,password_hash) values($1,'Buyer',$2)",[customer.email,await bcrypt.hash(customer.password,12)])
 assert.equal((await post('forgot',owner)).status,503)
 process.env.RESEND_API_KEY='test'
 process.env.EMAIL_FROM='test@example.invalid'
 assert.equal((await post('forgot',{email:'unknown@example.invalid'})).status,200)
 assert.equal(inbox.length,0)
 for(const [width,user] of [[390,owner],[1440,customer],[390,customer],[1440,owner]]){
   if(width===1440){
     process.env.GMAIL_USER='kitchen@gmail.com'
     process.env.GMAIL_APP_PASSWORD='abcd efgh ijkl mnop'
     nodemailer.createTransport=options=>{
       assert.equal(options.host,'smtp.gmail.com')
       assert.equal(options.secure,true)
       return {sendMail:async mail=>{
         assert.equal(mail.from.address,process.env.GMAIL_USER)
         inbox.push({...mail,to:[mail.to.address]})
         return {accepted:[mail.to.address]}
       }}
     }
   }else delete process.env.GMAIL_APP_PASSWORD
   if(user===owner)await pool.query('update pg_temp.admins set session_version=0')
   const prior=await post('login',user)
   assert.equal(prior.status,200)
   const p=await page(width,user===owner?'/admin':'/menu')
   if(user===customer)await p.locator('.account-open:visible').first().click()
   await btn(p,'Forgot password?').click()
   await fill(p,{email:user.email})
   await btn(p,'Send reset link').click()
   await p.getByText('Check your',{exact:false}).first().waitFor()
   const mail=inbox.at(-1)
   assert.equal(mail.to[0],user.email)
   const token=mail.text.match(/reset-password#([ac][0-9a-f]{64})/)[1]
   assert.ok(mail.html.includes(token))
   const count=inbox.length
   await post('forgot',{email:user.email})
   assert.equal(inbox.length,count)
   await p.goto(base+'/reset-password#'+token)
   await btn(p,'Reset password').waitFor()
   assert.ok(!p.url().includes('#'))
   await p.waitForTimeout(600)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   if(process.env.CK_PREVIEWS)await p.screenshot({path:process.env.CK_PREVIEWS+'/Recovery-'+width+'.jpg'})
   const password=crypto.randomUUID().slice(0,user===owner?15:8)
   const weak=password.slice(1)
   if(width===390)assert.equal((await post('reset',{token,password:weak,confirm:weak})).status,400)
   await fill(p,{password,confirm:'different'})
   await btn(p,'Reset password').click()
   await p.getByRole('alert').waitFor()
   await fill(p,{confirm:password})
   await btn(p,'Reset password').click()
   await btn(p,'Sign in').waitFor()
   assert.equal((await post('reset',{token,password,confirm:password})).status,410)
   const session=await request(root+'/api/account/session',{headers:{cookie:prior.headers.get('set-cookie').split(';')[0]}})
   assert.equal((await session.json()).user,null)
   assert.equal((await post('login',user)).status,401)
   assert.equal((await post('login',{email:user.email,password})).status,200)
   if(user===owner)assert.equal((await pool.query('select session_version from pg_temp.admins')).rows[0].session_version,1)
   user.password=password
   await p.context().close()
   console.log(width,'recovery passed')
 }
 await post('forgot',{email:customer.email})
 const token=inbox.at(-1).text.split('#')[1].split('\n')[0]
 await pool.query("update pg_temp.customer_accounts set reset_expires_at=now()-interval '1 minute'")
 assert.equal((await post('reset',{token,password:customer.password,confirm:customer.password})).status,410)
 console.log('Expiry passed')
}finally{
 await Promise.all(browser.contexts().map(c=>c.unrouteAll({behavior:'wait'})))
 await browser.close()
 server.close()
 await pending
 await client.query('rollback')
 client.release()
 await pool.end()
 console.log('Rolled back recovery fixtures')
}
