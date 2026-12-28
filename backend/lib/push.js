import * as webpush from 'web-push'
import {rateLimit} from 'express-rate-limit'
import {database} from './db.js'

export function validDevice(device){
  const {endpoint,keys}=device||{}
  if(typeof endpoint!=='string'||endpoint.length>1800||!keys)return false
  const url=URL.parse(endpoint)
  if(!url||url.protocol!=='https:'||url.username||url.password||url.port||url.hash)return false
  if(!/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(url.hostname))return false
  return typeof keys.auth==='string'&&typeof keys.p256dh==='string'&&
    /^[\w-]{22}$/.test(keys.auth)&&/^[\w-]{87}$/.test(keys.p256dh)&&Buffer.from(keys.p256dh,'base64url')[0]===4
}

async function identity(){
  const db=database()
  const read=async()=> (await db.query('select public_key,private_key from ck_push.identity_key')).rows[0]
  const existing=await read()
  if(existing)return existing
  const pair=webpush.generateVAPIDKeys()
  await db.query('insert into ck_push.identity_key(public_key,private_key) values($1,$2) on conflict do nothing',[pair.publicKey,pair.privateKey])
  return read()
}

async function send(device,kind,key){
  if(!validDevice(device))return false
  try{
    await webpush.sendNotification(device,kind,{TTL:600,urgency:'high',timeout:8000,
      vapidDetails:{subject:'mailto:clutchventures23@gmail.com',publicKey:key.public_key,privateKey:key.private_key}})
    return true
  }catch(e){
    if([404,410].includes(e.statusCode))await database().query('delete from ck_push.devices where endpoint=$1',[device.endpoint])
    return false
  }
}

export function pushRoutes(admin){
  admin.post('/push',rateLimit({windowMs:60000,limit:20}),async(req,res)=>{
    const {action,device}=req.body||{}
    const {id,version}=req.owner
    const db=database()
    if(action==='status'){
      const key=await identity()
      const {rowCount}=await db.query('select 1 from ck_push.devices where endpoint=$1 and admin_id=$2 and version=$3',[device?.endpoint||'',id,version])
      return res.json({publicKey:key.public_key,enabled:!!rowCount})
    }
    if(!validDevice(device))return res.sendStatus(400)
    if(action==='test'){
      // Give the owner time to close the dashboard and lock the phone.
      const timer=setTimeout(async()=>{
        try{
          const {rows}=await db.query(`select d.endpoint,d.keys from ck_push.devices d
            join public.admins a on a.id=d.admin_id and a.session_version=d.version
            where d.endpoint=$1 and d.admin_id=$2 and d.version=$3`,[device.endpoint,id,version])
          if(rows.length)await send(rows[0],'test',await identity())
        }catch{console.warn('Delayed push test unavailable')}
      },15000)
      timer.unref()
      return res.json({scheduled:true})
    }
    if(action==='disable'){
      await db.query('delete from ck_push.devices where endpoint=$1 and admin_id=$2',[device.endpoint,id])
      return res.json({enabled:false})
    }
    if(action!=='enable')return res.sendStatus(400)
    const {auth,p256dh}=device.keys
    if(!await send(device,'test',await identity()))return res.sendStatus(503)
    await db.query(`insert into ck_push.devices(endpoint,admin_id,version,keys) values($1,$2,$3,$4)
      on conflict(endpoint) do update set admin_id=excluded.admin_id,version=excluded.version,keys=excluded.keys`,
      [device.endpoint,id,version,{auth,p256dh}])
    res.json({enabled:true})
  })
}

export async function pushOrder(){
  if(process.env.RENDER!=='true'||process.env.NODE_ENV!=='production')return
  const {rows}=await database().query(`select d.endpoint,d.keys from ck_push.devices d
    join public.admins a on a.id=d.admin_id and a.session_version=d.version`)
  if(!rows.length)return
  const key=await identity()
  const results=await Promise.allSettled(rows.map(device=>send(device,'order',key)))
  if(results.some(result=>!result.value))console.warn('Some order pushes could not be delivered')
}
