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
    const p=await browser.newPage({viewport:{width,height:890}})
    p.setDefaultTimeout(15000)
    p.on('pageerror',e=>console.error(e.message))
    await p.addInitScript(()=>{
      sessionStorage.setItem('ck-visited','1')
      sessionStorage.setItem('ck-bag',JSON.stringify(Object.fromEntries(Array.from({length:25},(_,i)=>[i,1]))))
    })
    await p.goto(base+'/policies#privacy')
    await p.locator('.policy-copy dl dd').first().waitFor()
    assert.equal(await p.locator('.policy-copy dl dd').count(),6)
    for(const mode of ['light','dark']){
      if(mode==='dark')await p.locator('.theme-switch:visible').first().click()
      for(const id of ['delivery','cancellation','refunds','terms','privacy']){
        await p.locator('.policy-index a[href="#'+id+'"]').click()
        assert.equal(new URL(p.url()).hash,'#'+id)
        assert(await p.locator('article#'+id).isVisible())
        assert(await p.locator('.policy-footer a[href="/policies#'+id+'"]').isVisible())
      }
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      console.log(width,mode,'passed')
    }
    await p.goto(base+'/checkout')
    await p.locator('.policy-notice').waitFor()
    assert.equal(await p.locator('.policy-notice a').count(),5)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await p.close()
  }
}finally{await browser?.close();server.close()}
