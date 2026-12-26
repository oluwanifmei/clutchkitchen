import {askGroq} from '../lib/clutchie.js'
if(!process.env.GROQ_API_KEY?.trim()){
  console.log('Set GROQ_API_KEY in backend/.env.local and save.')
  process.exitCode=1
}else{
  try{
    const reply=await askGroq({message:'I want a wrap. Recommend the matching menu item.',products:[{id:1,name:'Shawarma wrap',price:2500},{id:2,name:'Zobo',price:500}],status:{accepting:true}})
    if(!reply?.ids.includes(1))throw Error()
    console.log('Clutchie passed a live Groq menu recommendation check.')
  }catch(error){
    console.error('Groq check failed:',error.statusCode||'connection or response validation')
    process.exitCode=1
  }
}
