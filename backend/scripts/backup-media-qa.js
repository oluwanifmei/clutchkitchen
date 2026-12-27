import {randomUUID,randomBytes} from 'node:crypto'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {seal,open} from '../lib/archive.js'
import {upload,download,remove,recoverObject} from '../lib/media.js'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'msedge'})
let clip
try{
  const page=await browser.newPage()
  clip=Buffer.from(await page.evaluate(async()=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    const recorder=new MediaRecorder(canvas.captureStream(10),{mimeType:'video/webm;codecs=vp8'})
    const data=new Promise(resolve=>recorder.ondataavailable=async e=>resolve(Array.from(new Uint8Array(await e.data.arrayBuffer()))))
    recorder.start()
    for(let i=0;i<8;i++){ctx.fillRect(0,0,i*20,60);await new Promise(r=>setTimeout(r,110))}
    recorder.stop()
    return data
  }))
  assert(clip.length>100)
}finally{await browser.close()}
const key=randomBytes(32)
for(const [bucket,mime,bytes] of [
  ['ck-menu','image/jpeg',fs.readFileSync('../frontend/public/10.jpg')],
  ['ck-stories','video/webm',clip],
  ['ck-receipts','image/png',fs.readFileSync('../frontend/public/clutch-kitchen.png')]
]){
  const file=await upload(bucket,bytes,mime)
  const name='storage/'+bucket+'/'+file
  let archive
  try{archive=seal(await download(bucket,file),name,key)}
  finally{await remove(bucket,file)}
  assert.throws(()=>open(archive,name,randomBytes(32)))
  assert.throws(()=>open(archive,name+'x',key))
  const target=randomUUID()
  await recoverObject(bucket,target,open(archive,name,key),mime)
  try{assert((await download(bucket,target)).equals(bytes))}
  finally{await remove(bucket,target)}
  console.log(bucket,'encrypted recovery and byte comparison passed')
}
