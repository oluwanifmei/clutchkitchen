import test from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import {expireUnpaidOrders} from '../lib/expiry.js'

test('expiry job only expires overdue awaiting_payment orders and skips proof_uploaded/paid',async()=>{
  let capturedSql=''
  const fakeClient={
    query:async(sql)=>{
      capturedSql=sql
      return {rows:[{order_number:'CK-11111111-2222-3333-4444-555555555555',provider:'bank_transfer'}]}
    }
  }
  const result=await expireUnpaidOrders(fakeClient)
  assert.match(capturedSql,/payment_status='awaiting_payment'/)
  assert.doesNotMatch(capturedSql,/proof_uploaded/)
  assert.match(capturedSql,/status='received'/)
  assert.match(capturedSql,/payment_expires_at\s*<=\s*now\(\)/)
  assert.equal(result.expiredCount,1)
  assert.equal(result.orders[0].order_number,'CK-11111111-2222-3333-4444-555555555555')
})

test('expiry job handles zero overdue orders cleanly',async t=>{
  process.env.DATABASE_URL='postgresql://postgres.example:fake@mock.pooler.supabase.com:6543/postgres'
  t.mock.method(pg.Pool.prototype,'query',async()=>({rows:[]}))
  const result=await expireUnpaidOrders()
  assert.equal(result.expiredCount,0)
  assert.deepEqual(result.orders,[])
})
