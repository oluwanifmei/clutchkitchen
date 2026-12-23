// Exercise the browser-only walkthrough with two tabs in an isolated profile.
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const owner=JSON.parse(readFileSync(0,'utf8').replace(/^\uFEFF/,''))
const browser=await chromium.launch({channel:'msedge'})
const base='http://127.0.0.1:5173'
try{
  const context=await browser.newContext()
  await context.route('**/api/payments/**',route=>route.abort())
  const a=await context.newPage()
  const p=await context.newPage()
  const fill=async(page,data)=>{
    for(const [name,value] of Object.entries(data))await page.fill('[name='+name+']',value)
  }
  await a.goto(base+'/admin#orders')
  await fill(a,owner)
  await a.click('.admin-login button')
  await a.waitForSelector('.tabs')
  for(const delivery of [true,false]){
    await p.setViewportSize({width:delivery?390:1440,height:860})
    await a.setViewportSize({width:delivery?1440:390,height:860})
    await p.goto(base+'/menu')
    await p.getByRole('button',{name:'Customize Spicy Indomie'}).click()
    await p.locator('.portion select').first().selectOption({index:1})
    await p.locator('.portion select').last().selectOption({index:1})
    await p.click('.confirm')
    await p.click('.bag-actions .cta')
    if(delivery){
      await p.selectOption('#details select','Zone A')
      await fill(p,{address:'Demo street'})
    }else await p.getByRole('button',{name:'Pickup'}).click()
    await fill(p,{customer:'Sample customer',phone:'08000000000'})
    const total=delivery?'₦3,250':'₦2,450'
    assert.equal(await p.locator('.grand b').textContent(),total)
    await p.getByRole('button',{name:'Review order'}).click()
    await p.getByRole('button',{name:'Place demo order'}).click()
    const ref=await p.locator('.track-ref').textContent()
    const row=a.locator('.preview-row').filter({hasText:ref})
    assert((await row.innerText()).includes(total))
    for(const title of ['Order confirmed','Preparing your food',delivery?'Out for delivery':'Ready for pickup',delivery?'Delivered':'Picked up']){
      await row.locator('button').click()
      await p.locator('.now h3').filter({hasText:title}).waitFor()
    }
    await row.locator('button').click()
    await row.waitFor({state:'detached'})
    console.log(delivery?'Delivery':'Pickup',total,'demo passed')
  }
}finally{await browser.close()}
