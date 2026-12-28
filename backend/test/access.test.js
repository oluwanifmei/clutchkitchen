import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import pg from 'pg'

test('Render request limits and customer, owner and receipt boundaries',async t=>{
  process.env.RENDER='true'
  process.env.DATABASE_URL='postgresql://postgres.example:dummy@mock.pooler.supabase.com:6543/postgres'
  process.env.SUPABASE_URL='https://mock.supabase.co'
  const {server}=await import('../server.js')
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  const request=(path,headers={},method='GET')=>fetch(base+path,{headers,method})
  const login=ip=>request('admin/login',{'x-forwarded-for':ip},'POST')
  for(let i=1;i<=10;i++)assert.equal((await login('192.0.2.'+i+', 198.51.100.1')).status,401)
  assert.equal((await login('198.51.100.1')).status,429)
  assert.equal((await login('198.51.100.2')).status,401)

  const file=randomUUID(),proof='admin/proofs/CK-'+randomUUID()
  const cookie={cookie:'ck_session='+'a'.repeat(64)}
  let owner=false,downloads=0
  t.mock.method(pg.Pool.prototype,'query',async(sql,args)=>{
    if(sql.includes('from account_sessions'))return {rows:[{email:'test@example.invalid',id:owner?1:null,customer_id:7}]}
    if(sql.includes('where o.account_id=$1')&&args[0]===7)return {rows:[]}
    if(sql.includes('order_id is null'))return {rows:[]}
    if(sql.includes('join orders o on o.id=i.order_id'))return {rows:[{mime:'image/png',object_key:file}]}
    if(sql.includes('from ck_media_access'))return {rows:[{token:'fixture'}]}
    throw Error('Unexpected database access')
  })
  const realFetch=global.fetch
  t.mock.method(global,'fetch',async(url,options)=>{
    if(String(url).startsWith(base))return realFetch(url,options)
    assert.equal(url.searchParams.get('bucket'),'ck-receipts')
    assert.equal(url.searchParams.get('file'),file)
    downloads++
    return new Response('sample')
  })
  for(const user of [{},cookie]){
    assert.equal((await request('admin/push',{...user,'x-clutch':'storefront','content-type':'application/json'},'POST')).status,401)
    assert.equal((await request(proof,user)).status,401)
    assert.equal((await request('admin/orders',user)).status,401)
    assert.equal((await request('admin/orders/confirm-payment',{...user,'x-clutch':'storefront','content-type':'application/json'},'POST')).status,401)
  }
  assert.equal((await request('account/orders',cookie)).status,200)
  assert.equal((await request('menu-images/'+file)).status,404)
  assert.equal(downloads,0)
  owner=true
  assert.equal((await request('account/orders',cookie)).status,401)
  assert.equal((await request('admin/orders/confirm-payment',cookie,'POST')).status,403)
  const receipt=await request(proof,cookie)
  assert.equal(receipt.status,200)
  assert.equal(receipt.headers.get('cache-control'),'private, no-store')
  assert.equal(await receipt.text(),'sample')
  assert.equal(downloads,1)
})
