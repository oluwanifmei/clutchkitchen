import test from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import {submitFeedback,warmFeedbackReply} from '../lib/feedback.js'
import {whatsappLink,sendEmail} from '../lib/notify.js'

function mockRes(){
  const out={statusCode:200,body:null}
  out.status=code=>{out.statusCode=code;return out}
  out.json=data=>{out.body=data;return out}
  out.set=()=>out
  return out
}

delete process.env.GMAIL_APP_PASSWORD
test('humanized feedback replies adapt warmly by rating tier',()=>{
  assert.match(warmFeedbackReply(1,'Ada'),/Ada.*sorry/i)
  assert.match(warmFeedbackReply(3,'Tunde'),/Tunde.*better/i)
  assert.match(warmFeedbackReply(4,'Chidi'),/Chidi.*5\/5/i)
  assert.match(warmFeedbackReply(5,'Kemi'),/kitchen smile.*Kemi/i)
})

test('submitFeedback validates inputs and saves valid reviews with warm reply',async t=>{
  process.env.DATABASE_URL='postgresql://postgres.example:fake@mock.pooler.supabase.com:6543/postgres'
  delete process.env.RESEND_API_KEY
  let inserted=false
  t.mock.method(pg.Pool.prototype,'query',async(sql)=>{
    if(sql.includes('insert into feedback')){
      inserted=true
      return {rows:[{id:12,rating:5,topic:'food',created_at:'2026-12-25T00:00:00Z'}]}
    }
    return {rows:[]}
  })

  const badRating=mockRes()
  await submitFeedback({body:{name:'Ada',rating:9,topic:'food',message:'Nice!'}},badRating)
  assert.equal(badRating.statusCode,400)

  const badTopic=mockRes()
  await submitFeedback({body:{name:'Ada',rating:5,topic:'invalid',message:'Nice!'}},badTopic)
  assert.equal(badTopic.statusCode,400)

  const okRes=mockRes()
  await submitFeedback({body:{name:'Ada Obi',rating:5,topic:'food',message:'Best risky burger in town!',order_reference:'CK-123'}},okRes)
  assert.equal(okRes.statusCode,201)
  assert.equal(inserted,true)
  assert.equal(okRes.body.saved,true)
  assert.match(okRes.body.reply,/Ada/)
})

test('whatsappLink normalizes Nigerian numbers and sendEmail skips safely without API key',async()=>{
  const link=whatsappLink('0801 234 5678','Hey Clutch Kitchen!')
  assert.equal(link,'https://wa.me/2348012345678?text=Hey%20Clutch%20Kitchen!')
  assert.equal(whatsappLink('123','hi'),null)

  delete process.env.RESEND_API_KEY
  const res=await sendEmail({to:'owner@example.com',subject:'Test',text:'Hello'})
  assert.equal(res.sent,false)
  assert.equal(res.reason,'not_configured')
})

test('guest reactions receive a natural acknowledgement without a placeholder name',()=>{
  for(const score of [1,2,3,4,5]){
    const reply=warmFeedbackReply(score,'Guest')
    assert.ok(reply)
    assert.doesNotMatch(reply,/Guest|Website Guest/)
  }
  assert.match(warmFeedbackReply(1,'Guest'),/sorry/)
  assert.match(warmFeedbackReply(5,'Guest'),/Perfect/)
})
