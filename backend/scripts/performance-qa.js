import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
process.env.SERVE_STOREFRONT='true'
const {server}=await import('../server.js')
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+server.address().port
let browser
try{
  browser=await chromium.launch({channel:'msedge'})
  for(const width of [390,1440]){
    const p=await browser.newPage({viewport:{width,height:880}})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('response',r=>{if(r.status()>=400&&!r.url().includes('/api/'))errors.push(r.url())})
    for(const path of ['/','/menu','/about','/catering','/checkout','/track','/orders','/policies','/admin','/reset-password']){
      await p.goto(base+path,{waitUntil:'domcontentloaded'})
      await p.waitForFunction(()=>document.querySelector('#root')?.innerText.trim().length>15&&!document.body.innerText.includes("Loading Clutch Kitchen")&&!document.querySelector('#welcome'))
      await p.evaluate(()=>document.fonts.ready)
      const stats=await p.evaluate(()=>({
        ms:Math.round(performance.now()),
        js:performance.getEntriesByType('resource').filter(x=>x.name.endsWith('.js')).reduce((total,x)=>total+x.encodedBodySize,0),
        overflow:document.documentElement.scrollWidth-innerWidth,
        offline:!!document.querySelector('.sync-note')
      }))
      console.log(width,path,stats.ms,stats.js,stats.overflow,stats.offline)
      assert.equal(stats.overflow,0,path)
      assert.equal(stats.offline,false,path)
      assert.deepEqual(errors,[])

    }
    let requests=0
    await p.route('**/api/storefront',route=>++requests===1?route.abort():route.continue())
    await p.goto(base+'/menu')
    await p.locator('.sync-note').waitFor()
    await p.locator('.sync-note').waitFor({state:'detached'})
    assert(requests>=2)
    assert.deepEqual(errors,[])
    console.log(width,'reconnected')
    await p.close()
  }
}finally{await browser?.close();server.close()}
