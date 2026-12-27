import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
process.env.SERVE_STOREFRONT='true'
process.env.GROQ_API_KEY='fixture'
const {server}=await import('../server.js')
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+server.address().port
process.env.FRONTEND_URL=base
const browser=await chromium.launch({channel:'msedge'})
const original=global.fetch
let calls=0
global.fetch=async(url,options)=>{
  if(url!=='https://api.groq.com/openai/v1/chat/completions')return original(url,options)
  calls++
  const {messages}=JSON.parse(options.body)
  const menu=JSON.parse(messages[0].content.split('\nMenu: ')[1])
  const dish=menu.find(p=>p.name.toLowerCase().includes('shawarma'))||menu[0]
  return Response.json({choices:[{message:{content:JSON.stringify({text:'How about this one?',ids:[dish.id],action:'menu'})}}]})
}
try{
  for(const width of [390,1440]){
    const p=await browser.newPage({viewport:{width,height:870}})
    await p.route('**/api/storefront',async route=>{
      const response=await route.fetch()
      const data=await response.json()
      await route.fulfill({response,json:{...data,kitchen:{...data.kitchen,accepting:true}}})
    })
    await p.goto(base+'/menu')
    await p.locator('.ck-chat-launcher').click()
    async function send(value){
      await p.locator('.ck-chat-form input').fill(value)
      const response=p.waitForResponse(r=>r.url()===base+'/api/clutchie')
      await p.locator('.ck-chat-form button').click()
      return (await response).json()
    }
    assert.equal((await send('Recommend a shawarma under 8k')).source,'groq')
    await p.locator('.clutchie-source').waitFor()
    await p.locator('.ck-chat-product button').last().click()
    assert(Object.values(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('ck-bag')))).includes(1))
    assert.equal((await send('Show meals under ₦1')).source,'menu')
    assert.equal((await send('My phone is 08000000000')).source,'local')
    console.log(width,'AI response, add, budget and privacy passed with mocked Groq')
    await p.close()
  }
  assert.equal(calls,2)
}finally{
  global.fetch=original
  await browser.close()
  server.close()
}
