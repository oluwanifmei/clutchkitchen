import test from 'node:test'
import assert from 'node:assert/strict'
import {validateDeployment} from '../lib/production.js'
import {server} from '../server.js'

const env={NODE_ENV:'production',JWT_SECRET:'x'.repeat(32),DATABASE_URL:'fixture',
  SUPABASE_URL:'https://db.example.com',SUPABASE_PUBLISHABLE_KEY:'fixture',FRONTEND_URL:'https://example.com'}

test('production requires HTTPS origins, backend configuration and bank-only payments',()=>{
  validateDeployment(env)
  validateDeployment({})
  for(const overrides of [{FRONTEND_URL:'http://example.com'},{FRONTEND_URL:'https://example.com/'},
    {SUPABASE_URL:'invalid'},{JWT_SECRET:'short'},{PAYSTACK_SECRET_KEY:'sk_test_fixture'},{DATABASE_URL:''}]){
    assert.throws(()=>validateDeployment({...env,...overrides}))
  }
  assert.throws(()=>validateDeployment({RENDER:'true'}))
})

test('API privacy headers and direct database health check',async t=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const root='http://127.0.0.1:'+server.address().port+'/api/'
  delete process.env.DATABASE_URL
  const health=await fetch(root+'health')
  assert.equal(health.status,503)
  const response=await fetch(root+'admin/dashboard')
  assert.equal(response.status,401)
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.equal(response.headers.get('referrer-policy'),'no-referrer')
  assert.equal(response.headers.get('x-content-type-options'),'nosniff')
})
