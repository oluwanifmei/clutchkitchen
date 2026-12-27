import test from 'node:test'
import assert from 'node:assert/strict'
import {askGroq,privateMessage} from '../lib/clutchie.js'

const sample={message:'Abeg I want shawarma under 3k',products:[{id:1,name:'Shawarma',price:2500}],status:{accepting:true}}
test('Clutchie keeps common private details out of AI requests',async()=>{
  for(const message of ['CK-12345678-abcd','0801 222 3333','a@example.com','10 Main Street','my OTP is 1111']){
    assert.ok(privateMessage(message))
    assert.equal(await askGroq({...sample,message},'fake'),null)
  }
  assert.equal(await askGroq(sample,''),null)
})
test('only available recommendations and safe actions reach the customer',async t=>{
  let answer={text:'Try the shawarma! Would you like a drink with that?',ids:[1,1,99],action:'menu'}
  t.mock.method(global,'fetch',async(url,opts)=>{
    assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
    assert.ok(!opts.body.includes('private@example.com'))
    return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]})
  })
  const reply=await askGroq({...sample,history:[{role:'user',text:'private@example.com'}]},'fake')
  assert.deepEqual(reply.ids,[1])
  answer.text='Try these under 3k'
  const budgetReply=await askGroq(sample,'fake')
  assert.deepEqual(budgetReply.ids,[1])
  assert.doesNotMatch(budgetReply.text,/3k/)
  answer.text='Pay ₦900'
  assert.equal(await askGroq(sample,'fake'),null)
  answer={text:'All done',ids:[],action:'place_order'}
  assert.equal(await askGroq(sample,'fake'),null)
})
test('provider limits do not expose the provider response body',async t=>{
  t.mock.method(global,'fetch',async()=>new Response('private',{status:429}))
  await assert.rejects(askGroq(sample,'fake'),{message:'Groq unavailable',statusCode:429})
})

test('Clutchie enforces the stated budget before and after the provider call',async t=>{
  const products=[...sample.products,{id:2,name:'Big wrap',price:3000}]
  const mock=t.mock.method(global,'fetch',async(_,options)=>{
    assert(!options.body.includes('Big wrap'))
    return Response.json({choices:[{message:{content:JSON.stringify({text:'I found a wrap for you.',ids:[2,1],action:'menu'})}}]})
  })
  for(const message of ['Abeg under 3k','below ₦3,000','my budget is 2.5k','I have 2500 naira']){
    assert.deepEqual((await askGroq({...sample,products,message},'fake')).ids,[1])
  }
  const reply=await askGroq({...sample,products,message:'under 2500'},'fake')
  assert.equal(reply.local,true)
  assert.equal(mock.mock.callCount(),4)
})
