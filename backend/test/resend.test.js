import test from 'node:test'
import assert from 'node:assert/strict'
import {sendEmail,orderEmail} from '../lib/notify.js'

Object.assign(process.env,{RESEND_API_KEY:'re_fake',EMAIL_FROM:'orders@example.invalid',EMAIL_REPLY_TO:'team@example.invalid',FRONTEND_URL:'https://example.invalid'})
test('order emails escape customer text and use a private tracking button',async t=>{
  let request
  t.mock.method(global,'fetch',async(url,options)=>{
    request={url,...options}
    return Response.json({id:'fixture'})
  })
  const result=await orderEmail({status:'ready_for_pickup',type:'pickup',email:'guest@example.invalid',total:2500},'CK-123','<b>Food</b> & rice')
  assert(result.sent)
  assert.equal(request.url,'https://api.resend.com/emails')
  assert.equal(request.headers.Authorization,'Bearer re_fake')
  const mail=JSON.parse(request.body)
  assert.equal(mail.reply_to,'team@example.invalid')
  assert.match(mail.html,/&lt;b&gt;Food&lt;\/b&gt; &amp; rice/)
  assert(mail.html.includes('href="https://example.invalid/track?payment=CK-123"'))
  assert(mail.text.includes('Ready for pickup'))
})
test('retry temporary failure once with the same idempotency key',async t=>{
  const keys=[]
  t.mock.method(global,'fetch',async(_,opts)=>{
    keys.push(opts.headers['Idempotency-Key'])
    return new Response(null,{status:keys.length===1?503:200})
  })
  assert((await sendEmail({to:'user@example.invalid',subject:'Test',text:'Test'})).sent)
  assert(keys[0]&&keys.length===2&&keys[0]===keys[1])
})
test('invalid recipients and exhausted quota never cause repeated requests',async t=>{
  const mock=t.mock.method(global,'fetch',async()=>new Response(null,{status:429}))
  assert(!(await sendEmail({to:'a@example.invalid,b@example.invalid',subject:'Test',text:'Test'})).sent)
  assert.equal(mock.mock.callCount(),0)
  assert(!(await sendEmail({to:'a@example.invalid',subject:'Test',text:'Test'})).sent)
  assert.equal(mock.mock.callCount(),1)
})
