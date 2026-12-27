import assert from 'node:assert/strict'
Object.assign(process.env,{RENDER:'true',RENDER_EXTERNAL_URL:'https://kitchen.example.invalid',FRONTEND_URL:'',NODE_ENV:'production',SERVE_STOREFRONT:'true'})
const {server}=await import('../server.js')
const {validateDeployment}=await import('../lib/production.js')
validateDeployment()
assert.equal(process.env.FRONTEND_URL,process.env.RENDER_EXTERNAL_URL)
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
try{
  const root='http://127.0.0.1:'+server.address().port
  for(const path of ['/','/menu','/about','/checkout','/catering','/admin','/track','/orders','/reset-password','/policies']){
    const page=await fetch(root+path)
    assert.equal(page.status,200,path)
    const body=await page.text()
    assert(body.includes('id="root"'))
    if(path==='/'){
      const asset=body.match(/src="(\/assets\/[^"]+\.js)"/)[1]
      assert.equal((await fetch(root+asset)).status,200)
    }
  }
  assert.equal((await fetch(root+'/api/health')).status,200)
  assert.equal((await fetch(root+'/api/admin/dashboard')).status,401)
  assert.equal((await fetch(root+'/api/unknown')).status,404)
  const store=await (await fetch(root+'/api/storefront')).json()
  assert(Array.isArray(store.products))
  console.log('Combined build passed with 10 routes, assets, health, storefront and private dashboard checks')
}finally{server.close()}
