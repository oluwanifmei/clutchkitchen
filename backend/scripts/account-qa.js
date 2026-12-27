import {createRequire} from 'node:module'
import bcrypt from 'bcryptjs'
import assert from 'node:assert/strict'
import {server} from '../server.js'
delete process.env.RESEND_API_KEY
import {database} from '../lib/db.js'
const {chromium}=createRequire(import.meta.url)('playwright')
const owner={email:'admin@example.invalid',password:crypto.randomUUID()}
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
  pending=run.catch(()=>{})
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
 for(const width of [390,1440]){
  const p=await page(width,'/')
  const credentials={email:crypto.randomUUID()+'@example.invalid',password:crypto.randomUUID()}
  const enter=async()=>{
    await p.locator('.account-open').click()
    await p.waitForSelector('.account-dialog[open]')
  }
  const signOut=async()=>{
    await btn(p,'Sign out').click()
    await p.waitForSelector('.account-open[aria-label="Sign in"]')
  }
  await enter()
  await btn(p,'Create account').click()
  await fill(p,{name:'Test Guest',...credentials})
  await btn(p,'Create account').click()
  await p.waitForSelector('.account-dialog a[href="/track"]')
  assert.equal(await p.locator('a[href="/admin"]').count(),0)
  assert.equal(await p.evaluate(async()=> (await fetch('/api/admin/dashboard')).status),401)
  await p.goto(base+'/admin')
  await p.getByText(/Customer account/).waitFor()
  await p.goto(base+'/')
  await enter()
  await signOut()
  await enter()
  await fill(p,credentials)
  await btn(p,'Sign in').last().click()
  await p.waitForSelector('.account-dialog a[href="/track"]')
  await p.click('.account-close')
  await p.locator('#bestsellers .dish-order button').first().click()
  await p.goto(base+'/checkout')
  await p.waitForFunction(()=>document.querySelector('[name=customer]')?.value==='Test Guest')
  assert.equal(await p.locator('[name=email]').inputValue(),credentials.email)
  await enter()
  await signOut()
  console.log(width,'registration, sign-in, customer access restrictions, checkout and sign-out passed')
  await enter()
  await fill(p,owner)
  await p.locator('.account-dialog .cta').click()
  await p.getByText('Administrators Dashboard').click()
  await p.waitForSelector('.metrics')
  const second=await p.context().newPage()
  await second.goto(base+'/admin')
  await second.waitForSelector('.metrics')
  await p.click('.store')
  await enter()
  await p.getByText('Administrators Dashboard').waitFor()
  await signOut()
  assert.equal(await p.evaluate(async()=> (await fetch('/api/admin/dashboard')).status),401)
  await second.waitForSelector('.admin-login',{timeout:10000})
  await second.close()
  console.log(width,'administrator switch, return to store and logout passed')
  await p.context().unrouteAll({behavior:'wait'})
  await p.context().close()
 }
}finally{
 await browser.close()
 server.close()
 await pending
 await client.query('rollback')
 client.release()
 await pool.end()
 console.log('Rolled back account fixtures')
}
