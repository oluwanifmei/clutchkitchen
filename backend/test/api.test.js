import test from 'node:test'
import assert from 'node:assert/strict'
import {server} from '../server.js'
import pg from 'pg'

test('local API',async t=>{
  process.env.DATABASE_URL='postgresql://postgres.example:dummy@mock.pooler.supabase.com:6543/postgres'
  t.mock.method(pg.Pool.prototype,'query',async sql=>{
    if(sql.includes('where p.is_available')) return {rows:[{name:'Toast'}]}
    return {rows:[]}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const get=(path,method='GET')=>fetch('http://127.0.0.1:'+server.address().port+path,{method})
  assert.deepEqual(await (await get('/api/health')).json(),{ok:true})
  assert.deepEqual(await (await get('/api/products')).json(),{products:[{name:'Toast'}]})
  assert.equal((await get('/api/products','POST')).status,405)
  assert.equal((await get('/unknown')).status,404)
  pg.Pool.prototype.query.mock.mockImplementation(()=>{throw Error('secret')})
  const res=await get('/api/health')
  assert.equal(res.status,503)
  assert.deepEqual(await res.json(),{error:'Database unavailable'})
})
