import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import pg from 'pg'
import {priceItem,webhook} from '../lib/payments.js'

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
    if(args[1]===350000&&!updates)updates++
  })
  assert.equal(await webhook({body,headers:{}},res),401)
  await webhook({body,headers},res)
  assert.equal(updates,0)
  amount=350000
  assert.equal(await webhook({body,headers},res),200)
  await webhook({body,headers},res)
  assert.equal(updates,1)
})
