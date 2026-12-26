import {channel} from 'node:diagnostics_channel'
import {remove} from '../lib/media.js'
const files=[]
channel('ck.media.upload').subscribe(entry=>files.push(entry))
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
  p.setDefaultTimeout(45000)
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
const post=(p,url,data)=>p.request.post(root+'/api/'+url,{headers,data})
try{
 await pool.query('create temporary table kitchen_stories (like public.kitchen_stories including all) on commit drop')
 const layout=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 for(const width of [390,1440]){
   const p=await page(width,'/admin')
   if(width===390)assert.equal((await post(p,'admin/stories/manage',{})).status(),401)
   await fill(p,owner)
   await btn(p,'Sign in').click()
   await p.locator('.ad-top').waitFor()
   if(width===390)await p.locator('.mobile-sections').selectOption('10')
   else await btn(p,'Stories').click()
   const clip=await p.evaluate(async()=>{
     const canvas=document.createElement('canvas')
     const ctx=canvas.getContext('2d')
     const recorder=new MediaRecorder(canvas.captureStream(10),{mimeType:'video/webm;codecs=vp8'})
     const data=new Promise(resolve=>recorder.ondataavailable=async e=>resolve(Array.from(new Uint8Array(await e.data.arrayBuffer()))))
     recorder.start()
     for(let i=0;i<8;i++){ctx.fillStyle='teal';ctx.fillRect(0,0,300,150);ctx.fillStyle='gold';ctx.fillText('Clutch',i*10,60);await new Promise(r=>setTimeout(r,110))}
     recorder.stop()
     return data
   })
   console.log('Video bytes',clip.length)
   await p.evaluate(()=>document.addEventListener('error',e=>{if(e.target.tagName==='VIDEO')window.videoIssue=e.target.error?.message},true))
   for(const [caption,file] of [['Photo','../frontend/public/10.jpg'],['Clip',{name:'story.webm',mimeType:'video/webm',buffer:Buffer.from(clip)}]]){
     await p.locator('.ck-studio input[type=file]').setInputFiles(file)
     await p.locator('[name=caption]').fill(caption)
     await p.locator('.ck-studio select').selectOption({index:1})
     await p.waitForFunction(()=>!document.querySelector('.ck-studio form button').disabled||document.querySelector('.ck-studio p').textContent.includes('previewed'))
     assert(!await btn(p,'Publish story').isDisabled(),await p.evaluate(()=>window.videoIssue)||'Preview failed')
     await btn(p,'Publish story').click()
     await p.locator('.ck-studio article').filter({hasText:caption}).waitFor()
     await p.waitForFunction(()=>!document.querySelector('.ck-studio fieldset').disabled)
     await layout(p)
     if(caption==='Photo')await p.locator('.theme-switch:visible').first().click()
     console.log(width,caption)
   }
   await btn(p,'Move first').click()
   await p.waitForFunction(()=>document.querySelector('.ck-studio article b')?.innerText==='Photo')
   const q=await page(width,'/')
   for(const mode of ['light','dark']){
     if(mode==='dark')await q.locator('.theme-switch:visible').first().click()
     await btn(q,'Photo').click()
     await layout(q)
     await q.locator('.ck-view img').evaluate(img=>img.decode())
     await btn(q,'Next story').click()
     await q.waitForFunction(()=>document.querySelector('.ck-view video')?.readyState>=2)
     await q.locator('.ck-order button').click()
     assert.equal(Object.values(await q.evaluate(()=>JSON.parse(sessionStorage['ck-bag'])))[0],mode==='light'?1:2)
     await q.keyboard.press('Escape')
     console.log(width,mode,'bag OK')
   }
   p.on('dialog',d=>d.accept())
   for(const count of [1,0]){
     await btn(p,'Remove').first().click()
     await p.waitForFunction(n=>document.querySelectorAll('.ck-studio article').length===n,count)
   }
   await q.close()
   await p.close()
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
 console.log('Rolled back story fixtures')
}
