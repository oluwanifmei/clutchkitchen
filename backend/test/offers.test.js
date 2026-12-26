import test from 'node:test'
import assert from 'node:assert/strict'
import {bestOffer} from '../lib/offers.js'
const pair={kind:'combo',first_id:1,second_id:2,minimum:0,amount:3000,title:'Pair'}
const percent={kind:'promotion',minimum:1000,percent:true,amount:10,title:'Sale'}
const code={kind:'code',minimum:3000,amount:1200,title:'Code'}
const items=[{id:1,quantity:1},{id:1,quantity:1},{id:2,quantity:3}]
const products=[{id:1,price:2500},{id:2,price:1000}]
test('combo applies once per complete pair across customizations and preserves extras',()=>{
  assert.equal(bestOffer([pair],items,products,8250).discount,1000)
  assert.equal(bestOffer([pair],items.slice(0,2),products,5000).discount,0)
})
test('highest eligible saving wins without stacking or discounting delivery',()=>{
  assert.deepEqual(bestOffer([pair,code,percent],items,products,8250),{title:'Code',discount:1200,usedCode:true})
  assert.equal(bestOffer([percent,code],items,products,2555).discount,255)
  assert.equal(bestOffer([percent,code],items,products,999).discount,0)
  assert.equal(bestOffer([{...code,amount:8500}],items,products,8250).discount,0)
})
