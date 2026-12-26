import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
const {chromium}=createRequire(import.meta.url)('playwright')
const dir=resolve(process.env.CK_PREVIEWS||'../Reviews')
await mkdir(dir,{recursive:true})
const products=['Shawarma','Risky Burger','Spicy Noodles','Zobo'].map((name,i)=>({id:i+1,name,image:['/5.jpg','/risky-burger.jpg','/noodles.jpg','/zobo.jpg'][i],category:name,available:true,price:[2500,1500,2000,500][i],desc:'Sample menu item'}))
const orders=Array.from({length:18},(_,i)=>{
 const item=products[i%4],quantity=1+i%3,step=i<5?[0,2,3,1,0][i]:4
 return {id:'CK-00000000-0000-4000-8000-'+String(i+12001).padStart(12,'0'),buyer:['Ada Bello','Tunde Ade','Ife Cole','Ola James'][i%4],phone:'08000000000',provider:'bank_transfer',payment_status:i===0?'proof_uploaded':step?'paid':'awaiting_payment',pickup:!!(i%2),amount:item.price*quantity,day:i<5?0:i%7,step,lines:[{name:item.name,quantity}],dish:quantity+' × '+item.name}
})
const db={products,orders,profile:{location:'Agbowo, Ibadan'},feedback:[{id:1,buyer:'Ife Cole',rating:5,topic:'Food',message:'Loved the shawarma.'}],packages:[{id:1,name:'The birthday spread',description:'Party menu',guests:25,available:true}],catering:[{id:1,buyer:'Ada Bello',name:'Birthday lunch',guests:50,status:'New',date:'2030-09-21',venue:'Ibadan'}]}
const browser=await chromium.launch({channel:'msedge'})
try{
 for(const width of [390,1440]){
 const p=await browser.newPage({viewport:{width,height:width===390?844:960}})
 p.setDefaultTimeout(9000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 // Never request real owner data or submit edits.
 await p.route('**/api/**',route=>{
 const path=new URL(route.request().url()).pathname
 if(route.request().method()!=='GET')return route.abort()
 if(path==='/api/account/session')return route.fulfill({json:{user:{role:'admin',name:'Administrator',email:'owner@example.invalid'}}})
 if(path==='/api/admin/dashboard')return route.fulfill({json:db})
 return route.abort()
 })
 const shot=async name=>{
 await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 await p.waitForTimeout(750)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' exceeds viewport')
 await p.screenshot({path:resolve(dir,'Owner-'+name+'-'+width+'.jpg'),quality:90,fullPage:name!=='Transfer'})
 console.log(width,name)
 }
 await p.goto('http://127.0.0.1:5173/admin')
 await p.waitForSelector('.shift-card')
 await p.evaluate(()=>document.fonts.ready)
 await p.waitForTimeout(3100)
 const tab=async i=>width<=620?p.locator('.mobile-sections').selectOption(String(i)):p.locator('.tabs button').nth(i).click()
 await shot('Overview')
 await p.locator('.shift-actions button').first().click()
 assert.equal(await p.locator('.record').count(),1)
 await p.locator('.record').first().click()
 await p.getByText('Confirm payment',{exact:true}).waitFor()
 await shot('Transfer')
 await p.keyboard.press('Escape')
 for(const [i,name] of ['Overview','Orders','Payments','Menu','Catering','Analytics','Packages','Settings','Reviews'].entries()){
 if(!i)continue
 await tab(i)
 await shot(name)
 if(i===1){
 await p.locator('.tools input').fill('Tunde')
 assert.equal(await p.locator('.record').count(),5)
 }
 if(i===5)await p.getByLabel('Period').selectOption('3')
 if(![5,7].includes(i)){
 await p.locator('.record').first().click()
 await p.waitForSelector('dialog[open]')
 await p.keyboard.press('Escape')
 }
 }
 await p.locator('.password-action').click()
 await p.waitForSelector('input[name=current]')
 await p.keyboard.press('Escape')
 assert.deepEqual(errors,[])
 await p.close()
 }
}finally{await browser.close()}
