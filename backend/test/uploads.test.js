import test from 'node:test'
import assert from 'node:assert/strict'
import {validateImageDataUrl,signCloudinaryParams,isAllowedUploadedImageUrl,uploadToCloudinary} from '../lib/uploads.js'

const REAL_PNG_1X1='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const FAKE_PNG_TEXT='data:image/png;base64,'+Buffer.from('<html><script>alert(1)</script></html>').toString('base64')
const SVG_PAYLOAD='data:image/svg+xml;base64,'+Buffer.from('<svg onload="alert(1)"/>').toString('base64')

test('validateImageDataUrl accepts real PNG and rejects SVG and fake headers',()=>{
  assert.equal(validateImageDataUrl(REAL_PNG_1X1).ok,true)
  assert.equal(validateImageDataUrl(SVG_PAYLOAD).ok,false)
  assert.equal(validateImageDataUrl(FAKE_PNG_TEXT).ok,false)
  assert.equal(validateImageDataUrl('not-a-data-url').ok,false)
})

test('signCloudinaryParams generates deterministic SHA-1 signature',()=>{
  const sig=signCloudinaryParams({timestamp:1700000000,folder:'clutch-kitchen/menu',public_id:'abc'},'secret123')
  assert.match(sig,/^[a-f0-9]{40}$/)
  const sig2=signCloudinaryParams({public_id:'abc',folder:'clutch-kitchen/menu',timestamp:1700000000},'secret123')
  assert.equal(sig,sig2)
})

test('isAllowedUploadedImageUrl only permits https res.cloudinary.com',()=>{
  assert.equal(isAllowedUploadedImageUrl('https://res.cloudinary.com/demo/image/upload/v1/dish.jpg'),true)
  assert.equal(isAllowedUploadedImageUrl('http://res.cloudinary.com/demo/image/upload/v1/dish.jpg'),false)
  assert.equal(isAllowedUploadedImageUrl('https://evil.example/dish.jpg'),false)
  assert.equal(isAllowedUploadedImageUrl('javascript:alert(1)'),false)
})

test('uploadToCloudinary returns 503 when not configured and uploads cleanly when configured',async t=>{
  delete process.env.CLOUDINARY_CLOUD_NAME
  delete process.env.CLOUDINARY_API_KEY
  delete process.env.CLOUDINARY_API_SECRET
  await assert.rejects(()=>uploadToCloudinary({dataUrl:REAL_PNG_1X1}),err=>err.status===503)

  process.env.CLOUDINARY_CLOUD_NAME='demo'
  process.env.CLOUDINARY_API_KEY='12345'
  process.env.CLOUDINARY_API_SECRET='secret'
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(url,'https://api.cloudinary.com/v1_1/demo/image/upload')
    assert.match(opts.body,/signature=/)
    return Response.json({secure_url:'https://res.cloudinary.com/demo/image/upload/v1/menu/test.png',width:800,height:600})
  })
  const out=await uploadToCloudinary({dataUrl:REAL_PNG_1X1,folder:'clutch-kitchen/menu',publicId:'test'})
  assert.equal(out.url,'https://res.cloudinary.com/demo/image/upload/v1/menu/test.png')
})
