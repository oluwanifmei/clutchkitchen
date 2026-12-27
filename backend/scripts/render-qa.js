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
    const origin=process.env.FRONTEND_URL
    const publicPaths=['/','/menu','/about','/catering','/policies']
    assert.equal(body.match(/<title>/g)?.length,1)
    if(publicPaths.includes(path)){
      assert(!body.includes('noindex'))
      assert(body.includes('<link rel="canonical" href="'+origin+path+'">'))
      assert(body.includes('property="og:url" content="'+origin+path+'"'))
      assert(body.includes('property="og:image" content="'+origin+'/clutch-share.jpg"'))
      assert(body.includes('property="og:description"'))
      assert(body.includes('name="twitter:card"'))
      assert(body.includes('<noscript>'))
    }else{
      assert(body.includes('noindex, nofollow'))
      assert(!body.includes('og:'))
      const tokenPage=await fetch(root+path+'?payment=private-test&token=private-test')
      assert.equal(await tokenPage.text(),body)
    }
    if(path==='/'){
      const data=JSON.parse(body.split('application/ld+json">')[1].split('</script>')[0])
      assert.equal(data['@type'],'Restaurant')
      assert.equal(data.menu,origin+'/menu')
      const map=await (await fetch(root+'/sitemap.xml')).text()
      assert.deepEqual([...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]).sort(),publicPaths.map(p=>origin+p).sort())
      assert((await (await fetch(root+'/robots.txt')).text()).includes('Sitemap: '+origin+'/sitemap.xml'))
      const card=await fetch(root+'/clutch-share.jpg')
      assert.equal(card.headers.get('content-type'),'image/jpeg')
      const bytes=Buffer.from(await card.arrayBuffer())
      const frame=bytes.indexOf(Buffer.from([255,192]))
      assert(frame>0)
      assert.equal(bytes.readUInt16BE(frame+5),630)
      assert.equal(bytes.readUInt16BE(frame+7),1200)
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
