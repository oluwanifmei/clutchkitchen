import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import pg from 'pg'
import {priceItem,webhook,createTransferOrder,submitProof} from '../lib/payments.js'

function mockRes(){
  const out={statusCode:200,body:null}
  out.status=code=>{out.statusCode=code;return out}
  out.sendStatus=code=>{out.statusCode=code;return out}
  out.json=data=>{out.body=data;return out}
  out.set=()=>out
  return out
}

test('bank transfer order calculates server total, sets expiry, and rejects tampered totals',async t=>{
  process.env.DATABASE_URL='postgresql://postgres.example:fake@mock.pooler.supabase.com:6543/postgres'
  const expires=new Date(Date.now()+30*60000).toISOString()
  let insertedTotal=null
  let insertedProvider=null
  t.mock.method(pg.Pool.prototype,'query',async(sql)=>{
    if(sql.includes('settings'))return {rows:[
      {key:'bank_name',value:'OPay'},
      {key:'account_number',value:'8012345678'},
      {key:'account_name',value:'Clutch Kitchen'}
    ]}
    return {rows:[]}
  })
  t.mock.method(pg.Pool.prototype,'connect',async()=>({
    query:async(sql,args)=>{
      if(sql.includes('delivery_fees'))return {rows:[{value:JSON.stringify({'UI':800,'Within Agbowo':800,Bodija:1500,Ojoo:1500,Ajibode:1500,Dugbe:2200})}]}
      if(sql.includes('kitchen_availability'))return {rows:[{value:JSON.stringify({revision:1,automatic:false,paused:false,minutes:null,days:Array(7).fill(null)})}]}
      if(sql.includes('from products'))return {rows:[{id:1,name:'Chicken shawarma',price:3500,options:{choices:['Hot'],extras:{Cheese:400}}}]}
      if(sql.includes('insert into customers'))return {rows:[{id:7}]}
      if(sql.includes('insert into orders')){
        insertedTotal=args[4]
        insertedProvider=args[7]
        return {rows:[{id:99,payment_expires_at:expires}]}
      }
      return {rows:[]}
    },
    release:()=>{}
  }))

  const baseBody={
    customer:'Ada',
    phone:'08012345678',
    email:'',
    delivery:true,
    zone:'UI',
    address:'12 Broad St',
    items:[{id:1,choice:'Hot',extras:['Cheese'],quantity:2}]
  }

  // Tampered browser expected total must be rejected with 409
  const badRes=mockRes()
  await createTransferOrder({body:{...baseBody,expected:100}},badRes)
  assert.equal(badRes.statusCode,409)

  // Real total: (3500 + 400) * 2 + 800 delivery = 8600
  const okRes=mockRes()
  await createTransferOrder({body:{...baseBody,expected:8600}},okRes)
  assert.equal(okRes.statusCode,201)
  assert.equal(insertedTotal,8600)
  assert.equal(insertedProvider,'bank_transfer')
  assert.equal(okRes.body.bank.bank_name,'OPay')
  assert.match(okRes.body.reference,/^CK-[a-f0-9-]{36}$/)
  assert.equal(okRes.body.payment_expires_at,expires)
})

test('payment proof rejects non-https URLs and updates valid bank transfer orders',async t=>{
  process.env.DATABASE_URL='postgresql://postgres.example:fake@mock.pooler.supabase.com:6543/postgres'
  const ref='CK-11111111-2222-3333-4444-555555555555'
  let updatedUrl=null
  t.mock.method(pg.Pool.prototype,'query',async(sql,args)=>{
    if(args[1])updatedUrl=args[1]
    return {rows:[{payment_status:'proof_uploaded',payment_proof_url:args[1]||null}]}
  })

  const xssRes=mockRes()
  await submitProof({params:{reference:ref},body:{proof_url:'javascript:alert(1)'}},xssRes)
  assert.equal(xssRes.statusCode,400)

  const httpRes=mockRes()
  await submitProof({params:{reference:ref},body:{proof_url:'http://example.com/receipt.png'}},httpRes)
  assert.equal(httpRes.statusCode,400)

  const okRes=mockRes()
  await submitProof({params:{reference:ref},body:{proof_url:'https://example.com/receipt.png'}},okRes)
  assert.equal(okRes.statusCode,200)
  assert.equal(updatedUrl,'https://example.com/receipt.png')
  assert.equal(okRes.body.payment_status,'proof_uploaded')

  // Empty proof URL ("I have paid" tap without link) still succeeds
  const tapRes=mockRes()
  await submitProof({params:{reference:ref},body:{proof_url:''}},tapRes)
  assert.equal(tapRes.statusCode,200)
  assert.equal(tapRes.body.payment_status,'proof_uploaded')
})

test('official menu combo calculations match approved menu card prices',()=>{
  const burgerSmall={price:1100,options:{choices:['Regular','Extra cream','Extra spice','Cream & spice'],extras:{'Extra Egg':400,Sausage:400,'Chicken Filling':1500,'Beef Suya Filling':1500}}}
  const burgerMed={price:1600,options:burgerSmall.options}
  const burgerBig={price:1800,options:burgerSmall.options}
  const noodles2={price:1500,options:{choices:['Regular','Extra spicy','Veggies & onions','Spicy + veggies & onions'],extras:{'Extra Noodle':500,'Extra Egg':400,Sausage:400,'Shredded Chicken':1200,'Drumstick / Thigh':1500,Plantain:500,'Smoked Fish':500,Ponmo:500,Turkey:3000,Prawn:1000,Beef:1000}}}

  assert.equal(priceItem(burgerSmall,{choice:'Regular',extras:['Extra Egg'],quantity:1}),1500)
  assert.equal(priceItem(burgerMed,{choice:'Extra spice',extras:['Extra Egg'],quantity:1}),2000)
  assert.equal(priceItem(burgerBig,{choice:'Cream & spice',extras:['Extra Egg'],quantity:1}),2200)
  assert.equal(priceItem(burgerBig,{choice:'Regular',extras:['Extra Egg','Chicken Filling'],quantity:2}),3700)
  assert.equal(priceItem(noodles2,{choice:'Spicy + veggies & onions',extras:['Plantain','Sausage','Beef'],quantity:1}),3400)
})

test('server prices override browser prices',()=>{
  const product={price:3500,options:{choices:['Hot'],extras:{Cheese:400}}}
  const item={price:1,quantity:2,choice:'Hot',extras:['Cheese']}
  assert.equal(priceItem(product,item),3900)
  assert.equal(priceItem(product,{...item,extras:['Cheese','Cheese']}),null)
})
test('test payment requires verified provider data and exact amount',async t=>{
  process.env.DATABASE_URL='postgresql://postgres.example:fake@mock.pooler.supabase.com:6543/postgres'
  process.env.PAYSTACK_SECRET_KEY='sk_test_fixture'
  process.env.PAYSTACK_WEBHOOK_SECRET='whsec_fixture'
  const reference='CK-11111111-2222-3333-4444-555555555555'
  const body=Buffer.from(JSON.stringify({event:'charge.success',data:{reference}}))
  const stamp=Math.floor(Date.now()/1000)
  const sign=createHmac('sha512','whsec_fixture').update(stamp+'.').update(body).digest('hex')
  const headers={'paystack-signature':'t='+stamp+',v1=whk_test:'+sign}
  const res={sendStatus:n=>n}
  let amount=1
  let updates=0
  t.mock.method(globalThis,'fetch',async()=>Response.json({status:true,data:{reference,domain:'test',currency:'NGN',status:'success',amount}}))
  t.mock.method(pg.Pool.prototype,'query',async(sql,args)=>{
    assert.match(sql,/total::bigint\*100=\$2/)
    assert.match(sql,/payment_status='awaiting_payment'/)
    if(args[1]===350000&&!updates){updates++;return {rows:[{total:3500,type:'delivery',email:''}]}}
    return {rows:[]}
  })
  assert.equal(await webhook({body,headers:{}},res),401)
  await webhook({body,headers},res)
  assert.equal(updates,0)
  amount=350000
  assert.equal(await webhook({body,headers},res),200)
  await webhook({body,headers},res)
  assert.equal(updates,1)
})
