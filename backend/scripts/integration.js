import {server} from '../server.js'
import {createHmac,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {database} from '../lib/db.js'
delete process.env.GMAIL_APP_PASSWORD
const run='QA-'+randomUUID()
console.log('Synthetic fixture:',run)
const original=global.fetch
const admin=JSON.parse((await import('node:fs')).readFileSync(0,'utf8').replace(/^\uFEFF/,''))
process.env.PAYSTACK_SECRET_KEY='sk_test_local_fixture'
process.env.PAYSTACK_WEBHOOK_SECRET=''
let charge
global.fetch=async(url,options)=>{
  if(!url.startsWith('https://api.paystack.co/'))return original(url,options)
  if(url.endsWith('/initialize')){
    charge=JSON.parse(options.body)
    return Response.json({status:true,data:{authorization_url:'https://checkout.paystack.com/test'}})
  }
  return Response.json({status:true,data:{...charge,status:'success',domain:'test'}})
}
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const root='http://127.0.0.1:'+server.address().port+'/api/'
let token=''
async function request(path,data,status=200,headers={}){
  const result=await fetch(root+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:data?JSON.stringify(data):undefined})
  assert.equal(result.status,status,path+' HTTP '+result.status)
  return result.headers.get('content-type')?.includes('json')?result.json():null
}
try{
  await request('admin/dashboard',null,401)
  await request('admin/login',{email:admin.email,password:'wrong'},401)
  token=(await request('admin/login',admin)).token
  assert.ok(token)
  await request('admin/dashboard')
  console.log('Authentication and dashboard OK')
  for(const delivery of [true,false]){
    const data={customer:run,phone:'08000000000',email:'fixture@example.invalid',address:'Synthetic test',delivery,zone:'Zone B',items:[{id:2,quantity:2,choice:'Hot',extras:['Cheese']}],expected:delivery?9300:7800}
    await request('payments/initialize',{...data,expected:1},409)
    const {reference:id}=await request('payments/initialize',data)
    assert.equal(charge.amount,data.expected*100)
    await request('admin/orders',{id,step:2},409)
    const event={event:'charge.success',data:{reference:id}}
    const signature=createHmac('sha512',process.env.PAYSTACK_SECRET_KEY).update(JSON.stringify(event)).digest('hex')
    await request('payments/webhook',event,401)
    const send=()=>request('payments/webhook',event,200,{'x-paystack-signature':signature})
    await send()
    assert.equal((await request('orders/'+id)).payment_status,'paid')
    for(const step of [2,3,4]){
      await request('admin/orders',{id,step})
      await send()
      assert.equal((await request('orders/'+id)).status,step===2?'preparing':step===3?delivery?'out_for_delivery':'ready_for_pickup':'completed')
    }
    console.log(delivery?'Delivery OK':'Pickup OK')
  }
  const event=await request('catering-requests',{Name:run,Phone:'08000000000',Guests:'25',Date:'2031-05-02',Location:'Synthetic test',Package:'Build your own',Event:'Test'},201)
  const id=+event.reference.slice(3)
  await request('admin/catering',{id,quote:50000,status:'Quoted',notes:'QA'})
  assert.ok((await request('admin/dashboard')).catering.some(c=>c.id===id&&c.status==='Quoted'))
  console.log('Catering OK')
}finally{
  server.close()
  await database().end()
}
