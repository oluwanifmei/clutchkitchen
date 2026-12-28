import test from 'node:test'
import assert from 'node:assert/strict'
import {generateVAPIDKeys,generateRequestDetails} from 'web-push'
import {randomBytes} from 'node:crypto'
import {validDevice} from '../lib/push.js'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

test('private device push is restricted to browser services and encrypts order notices',()=>{
  const keys={auth:randomBytes(16).toString('base64url'),p256dh:generateVAPIDKeys().publicKey}
  for(const endpoint of ['http://localhost','https://fcm.googleapis.com.invalid/','https://example.org','https://push.apple.com:8080/'])
    assert.equal(validDevice({endpoint,keys}),false)
  const device={endpoint:'https://fcm.googleapis.com/fcm/send/sample',keys}
  assert.ok(validDevice(device))
  const request=generateRequestDetails(device,'order',{TTL:600,urgency:'high',timeout:8000,
    vapidDetails:{subject:'mailto:owner@example.org',...generateVAPIDKeys()}})
  assert.equal(request.body.includes(Buffer.from('order')),false)
})

test('background worker hides customer data and opens Orders',async()=>{
  const listeners={},alerts=[]
  let opened
  const self={addEventListener:(k,f)=>listeners[k]=f,registration:{showNotification:(...a)=>alerts.push(a)},clients:{openWindow:url=>opened=url}}
  runInNewContext(readFileSync(new URL('../../frontend/public/owner-push.js',import.meta.url),'utf8'),{self})
  for(const value of ['test','order'])listeners.push({data:{text:()=>value},waitUntil:()=>{}})
  assert.match(alerts[0][0],/Test/)
  assert.match(alerts[1][0],/order/)
  assert.equal(alerts[1][1].silent,false)
  listeners.notificationclick({notification:{close(){}},waitUntil:()=>{}})
  assert.equal(opened,'/admin#orders')
})
