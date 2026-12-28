// --live loads deployed assets only. API data is always simulated.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'msedge'})
const live=process.argv.includes('--live')
const base=live?'https://clutch-kitchen.onrender.com':'http://localhost'
try{
  await Promise.all([390,820,1440].map(async width=>{
    const p=await browser.newPage({viewport:{width,height:850},isMobile:width<1000,hasTouch:width<1000,serviceWorkers:'block',colorScheme:width===820?'light':'dark'})
    p.setDefaultTimeout(live?45000:10000)
    p.on('pageerror',e=>console.log(e.message))
    await p.addInitScript(live=>{
      const start=OscillatorNode.prototype.start
      window.strikes=0
      OscillatorNode.prototype.start=function(...args){window.strikes++;return start.apply(this,args)}
      const interval=window.setInterval
      if(!live)window.setInterval=(fn,ms,...args)=>interval(fn,ms===15000?500:ms,...args)
    },live)
    const order=id=>({id,step:0,day:0,amount:250,pickup:true,lines:[],buyer:'Sample',dish:'Zobo',payment_status:'awaiting_payment'})
    const orders=[order('existing')]
    await p.route('**/*',r=>{
      const {origin,pathname}=new URL(r.request().url())
      if(origin!==base)return r.abort()
      if(pathname.startsWith('/api/'))return r.fulfill({json:pathname==='/api/account/session'
        ?{user:{role:'admin',email:'admin@example.invalid'}}
        :{orders,products:[],catering:[],feedback:[],packages:[],profile:{},fees:{}}})
      if(live)return r.request().method()==='GET'?r.continue():r.abort()
      return r.fulfill({path:'../frontend/dist'+(pathname==='/admin'?'/index.html':pathname)})
    })
    await p.goto(base+'/admin#orders')
    const button=name=>p.getByRole('button',{name,exact:true})
    const card=p.locator('.ck-arrival')
    await button('Enable sound').click()
    await button('Mute').waitFor()
    assert.equal(await card.count(),0)
    orders.unshift(order('new'))
    await card.waitFor()
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    if(live){
      console.log(width,'new order alert visible')
      await p.waitForFunction(()=>window.strikes===16)
      console.log(width,'both reminders played')
    }
    await button('View orders').click()
    await p.waitForResponse(r=>r.url().endsWith('/admin/dashboard'))
    assert.equal(await card.count(),0)
    assert.equal(await p.evaluate(()=>window.strikes),live?16:8)
    await button('Mute').click()
    orders.unshift(order('muted'))
    await card.waitFor()
    assert.equal(await p.evaluate(()=>window.strikes),live?16:8)
    await button('Dismiss').click()
    await p.reload()
    await button('Enable sound').waitFor()
    assert.equal(await card.count(),0)
    console.log(width,'passed')
    await p.close()
  }))
}finally{await browser.close()}
