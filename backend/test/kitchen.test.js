import test from 'node:test'
import assert from 'node:assert/strict'
import {availability,validKitchen} from '../lib/kitchen.js'

const daily={revision:1,automatic:true,paused:false,minutes:25,days:Array(7).fill(['08:00','21:00'])}
const at=(time,settings=daily)=>availability(settings,new Date('2026-12-28T'+time+':00Z'))

test('Ibadan hours include opening and exclude closing, independent of host timezone',()=>{
  assert.equal(at('06:59').accepting,false)
  assert.equal(at('07:00').accepting,true)
  assert.equal(at('19:59').accepting,true)
  assert.equal(at('20:00').accepting,false)
  assert.equal(at('22:00').detail,'Opens tomorrow 8:00 AM')
})
test('pause wins over both automatic and manual acceptance',()=>{
  for(const automatic of [true,false]){
    assert.equal(at('12:00',{...daily,automatic,paused:true}).accepting,false)
  }
  assert.equal(at('03:00',{...daily,automatic:false}).accepting,true)
})
test('Sunday overnight and closed weekdays',()=>{
  const data={...daily,days:[null,null,null,null,null,null,['20:00','03:00']]}
  assert.equal(at('01:59',data).accepting,true)
  assert.equal(at('02:00',data).detail,'Opens Sun 8:00 PM')
})
test('reject broken schedules, overlapping overnight hours and invalid estimates',()=>{
  for(const patch of [{minutes:-1},{minutes:241},{minutes:2.5},{minutes:'10'},{days:[]},
    {paused:1},{days:Array(7).fill(null)},{days:Array(7).fill(['10:00','10:00'])},
    {days:Array(7).fill(['08:00','24:00'])},{days:[['23:00','10:00'],...daily.days.slice(1)]}]){
    assert.equal(validKitchen({...daily,...patch}),false)
  }
})

test('customer hours distinguish midnight from noon',()=>{
  assert.equal(at('12:00',{...daily,days:Array(7).fill(['00:00','12:00'])}).hours,'Every day 12:00 AM – 12:00 PM')
})
