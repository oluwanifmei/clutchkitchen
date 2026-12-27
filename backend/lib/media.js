import {channel} from 'node:diagnostics_channel'
import {randomUUID} from 'node:crypto'
import {database} from './db.js'

let cached
async function request(bucket,file,method,body,mime){
  if(!['ck-menu','ck-receipts','ck-stories'].includes(bucket)||!/^[a-f0-9-]{36}$/.test(file))throw Error('Invalid media path')
  const url=new URL('/functions/v1/kitchen-media',process.env.SUPABASE_URL)
  if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co'))throw Error('Invalid storage host')
  if(!cached||cached.until<Date.now()){
    const {rows:[row]}=await database().query('select token from ck_media_access')
    cached={token:row.token,until:Date.now()+60000}
  }
  url.search=new URLSearchParams({bucket,file})
  const headers={'x-kitchen-media':cached.token}
  if(mime)headers['content-type']=mime
  const response=await fetch(url,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(18000)})
  if(!response.ok)throw Error('Media '+method+' returned '+response.status)
  if(method==='GET')return Buffer.from(await response.arrayBuffer())
}
// POST creates a new object only. No upsert is requested.
export const recoverObject=(bucket,file,bytes,mime)=>request(bucket,file,'POST',bytes,mime)
export const download=(bucket,file)=>request(bucket,file,'GET')
export const remove=(bucket,file)=>request(bucket,file,'DELETE')
export async function upload(bucket,buffer,mime){
  const file=randomUUID()
  await request(bucket,file,'POST',buffer,mime)
  channel('ck.media.upload').publish({bucket,file})
  return file
}

export async function storeMedia(bucket,bytes,mime,save){
  const key=await upload(bucket,bytes,mime)
  try{
    const result=await save(key)
    if(!result.rowCount)await discard(bucket,key)
    return result
  }catch(error){
    // A disconnected client may already have committed. Never delete a referenced object.
    if(error.severity==='ERROR')await discard(bucket,key)
    else console.warn('Verify storage reference after database connection loss',bucket,key)
    throw error
  }
}
async function discard(bucket,key){
  try{await remove(bucket,key)}
  catch{await database().query('insert into ck_media_cleanup(bucket,object_key) values($1,$2) on conflict do nothing',[bucket,key])}
}

export async function cleanMedia(){
  const db=database()
  const {rows}=await db.query('select bucket,object_key from ck_media_cleanup order by created_at limit 10')
  for(const row of rows){
    try{
      await remove(row.bucket,row.object_key)
      await db.query('delete from ck_media_cleanup where object_key=$1',[row.object_key])
    }catch{console.warn('Media cleanup pending',row.bucket)}
  }
}
