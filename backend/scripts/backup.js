import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {seal,open} from '../lib/archive.js'
import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {database} from '../lib/db.js'
import {download} from '../lib/media.js'

const root=fileURLToPath(new URL('../../',import.meta.url))
const home=path.join(os.homedir(),'ClutchKitchenBackups')
const keyPath=path.join(process.env.LOCALAPPDATA||os.homedir(),'ClutchKitchen','recovery.key')
const tables='categories products admins customers customer_accounts catering_packages settings orders order_items catering_requests customer_favourites delivery_addresses feedback kitchen_offers kitchen_images kitchen_stories'.split(' ')
const skipped=['account_sessions','ck_media_cleanup','ck_media_access']
const digest=b=>createHash('sha256').update(b).digest('hex')
const [mode='backup',arg]=process.argv.slice(2)
const scheduled=arg==='--key-stdin' && mode!=='export'
const input=scheduled?undefined:arg
let key,stage='initialization'

const source=t=>t==='settings'?'select key,value from public.settings':'select * from public.'+t
async function records(client,t){
  const {rows:[{data}]}=await client.query('select coalesce(jsonb_agg(to_jsonb(x)),\'[]\')::text data from ('+source(t)+') x')
  return JSON.parse(data)
}
async function snapshot(){
  const db=await database().connect()
  const data={}
  try{
    await db.query('begin isolation level repeatable read read only')
    await db.query("set local timezone='UTC'")
    const {rows}=await db.query("select tablename from pg_tables where schemaname='public'")
    assert.deepEqual(rows.map(r=>r.tablename).sort(),[...tables,...skipped].sort())
    for(const t of tables){
      stage='snapshot '+t
      data[t]=await records(db,t)
      if(t==='admins'||t==='customer_accounts')for(const r of data[t]){
        r.reset_digest=null
        r.reset_expires_at=null
      }
    }
    assert.equal(data.settings.length,14,'Unexpected settings count')
    await db.query('commit')
    return data
  }catch(err){await db.query('rollback');throw err}
  finally{db.release()}
}

function sql(data,hasPush){
  const names=[...tables,'account_sessions','ck_media_cleanup'].map(t=>'public.'+t).join(',')
  const statements=['begin;', "set local timezone='UTC';","set local standard_conforming_strings=on;",
    "do $$ begin if exists(select 1 from public.orders) or exists(select 1 from public.admins) or exists(select 1 from public.customer_accounts) or exists(select 1 from public.customers) then raise exception 'Use an empty recovery project'; end if; end $$;",
    'truncate '+(hasPush?'ck_push.devices,':'')+names+' restart identity;']
  for(const t of tables){
    const value=JSON.stringify(data[t]).replaceAll("'","''")
    const from="jsonb_populate_recordset(null::public."+t+",'"+value+"'::jsonb)"
    statements.push(t==='settings'?'insert into public.settings(key,value) select key,value from '+from+';':'insert into public.'+t+' select * from '+from+';')
    statements.push("do $$ declare seq text:=pg_get_serial_sequence('public."+t+"','id'); begin if seq is not null then perform setval(seq,coalesce(max(id),1),count(*)>0) from public."+t+"; end if; end $$;")
    if(typeof data[t][0]?.id!=='number')statements.pop()
  }
  return statements.join('\n')+'\ncommit;'
}

async function backup(dir){
  const data=await snapshot()
  const files=[]
  function add(name,b){
    const id=randomUUID()
    files.push({name,id,hash:digest(b)})
    fs.writeFileSync(path.join(dir,id),seal(b,name,key),{flag:'wx'})
  }
  for(const folder of ['frontend/public','backend/supabase']){
    for(const f of fs.readdirSync(path.join(root,folder),{recursive:true,withFileTypes:true})){
      if(!f.isFile())continue
      const from=path.join(f.parentPath,f.name)
      const name=path.relative(root,from).split(path.sep).join('/')
      if(name.startsWith('backend/supabase/')&&!/^backend\/supabase\/(migrations\/[^/]+\.sql|functions\/kitchen-media\/index\.ts|config\.toml)$/.test(name))continue
      add(name,fs.readFileSync(from))
    }
  }
  for(const [bucket,row] of [...data.kitchen_images.map(r=>[r.order_id==null?'ck-menu':'ck-receipts',r]),...data.kitchen_stories.map(r=>['ck-stories',r])]){
    stage='download '+bucket
    const bytes=await download(bucket,row.object_key)
    assert(bytes.length>0)
    add('storage/'+bucket+'/'+row.object_key,bytes)
  }
  stage='write encrypted index'
  fs.writeFileSync(path.join(dir,'index.ckb'),seal(gzipSync(JSON.stringify({data,files})),'index',key),{flag:'wx'})
}
async function verify(dir,exportDir){
  stage='decrypt archive'
  const index=fs.readFileSync(path.join(dir,'index.ckb'))
  const {data,files}=JSON.parse(gunzipSync(open(index,'index',key)))
  index[29]^=1
  assert.throws(()=>open(index,'index',key))
  const expected=[...data.kitchen_images.map(r=>'storage/'+(r.order_id==null?'ck-menu':'ck-receipts')+'/'+r.object_key),...data.kitchen_stories.map(r=>'storage/ck-stories/'+r.object_key)]
  assert.deepEqual(files.map(f=>f.name).filter(n=>n.startsWith('storage/')).sort(),expected.sort())
  const migrations=[]
  for(const f of files){
    stage='verify '+f.name.split('/')[0]
    assert(!f.name.includes('..')&&!f.name.includes('\\')&&/^(frontend|backend|storage)\//.test(f.name))
    const bytes=open(fs.readFileSync(path.join(dir,f.id)),f.name,key)
    assert.equal(digest(bytes),f.hash)
    if(f.name.startsWith('backend/supabase/migrations/'))migrations.push([f.name,bytes.toString()])
    if(exportDir){
      const target=path.join(exportDir,f.name)
      fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700})
      fs.writeFileSync(target,bytes,{flag:'wx',mode:0o600})
    }
  }
  stage='isolated PostgreSQL'
  const pg=new PGlite()
  try{
    await pg.exec("create role anon;create role authenticated;create role service_role;create schema storage;create table storage.buckets(id text,name text, public boolean,file_size_limit bigint,allowed_mime_types text[])")
    for(const [name,migration] of migrations.sort()){
      stage=name
      await pg.exec('begin;'+migration+'\n;commit;')
    }
    stage='restore rows'
    const script=sql(data,migrations.some(([name])=>name.endsWith('_owner_push.sql')))
    await pg.exec(script)
    const sorted=rows=>rows.map(row=>JSON.stringify(row)).sort()
    for(const t of tables){
      stage='compare '+t
      assert.deepEqual(sorted(await records(pg,t)),sorted(data[t]))
    }
    if(exportDir){
      const objects=[...data.kitchen_images.map(r=>[r.order_id==null?'ck-menu':'ck-receipts',r.object_key,r.mime]),...data.kitchen_stories.map(r=>['ck-stories',r.object_key,r.mime])]
      fs.writeFileSync(path.join(exportDir,'media.json'),JSON.stringify(objects),{flag:'wx',mode:0o600})
    }
    if(exportDir)fs.writeFileSync(path.join(exportDir,'restore.sql'),script,{flag:'wx',mode:0o600})
    console.log('Verified',tables.length,'data tables,',migrations.length,'migrations,',files.filter(f=>f.name.startsWith('frontend/')).length,'website files and',files.filter(f=>f.name.startsWith('storage/')).length,'storage objects.')
  }finally{await pg.close()}
}

try{
  if(!['verify','backup','export'].includes(mode))throw Error()
  if(mode==='backup'){
    fs.mkdirSync(home,{recursive:true,mode:0o700})
    if(!scheduled&&!fs.existsSync(keyPath)){
      stage='missing recovery key'
      if(fs.readdirSync(home).some(name=>name!=='daily.log'))throw Error()
      fs.mkdirSync(path.dirname(keyPath),{recursive:true,mode:0o700})
      fs.writeFileSync(keyPath,randomBytes(32),{flag:'wx',mode:0o600})
    }
  }
  stage='reading recovery key'
  key=fs.readFileSync(scheduled?0:keyPath)
  assert.equal(key.length,32)
  const id=mode==='backup'?new Date().toISOString().replaceAll(':','-'):input||fs.readdirSync(home).filter(n=>n.endsWith('Z')).sort().at(-1)
  assert(/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/.test(id))
  const dir=path.join(home,id)
  if(mode==='backup'){
    const pending=dir+'.partial'
    fs.mkdirSync(pending,{mode:0o700})
    stage='connecting to database'
    await backup(pending)
    await verify(pending)
    fs.renameSync(pending,dir)
    if(process.env.CK_BACKUP_MIRROR){
      stage='encrypted mirror'
      const mirror=path.resolve(process.env.CK_BACKUP_MIRROR,id)
      if(mirror.toLowerCase().startsWith(root.toLowerCase()))throw Error()
      fs.mkdirSync(mirror,{recursive:true,mode:0o700})
      for(const name of fs.readdirSync(dir)){
        const from=path.join(dir,name),to=path.join(mirror,name)
        fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL)
        assert.equal(digest(fs.readFileSync(to)),digest(fs.readFileSync(from)))
      }
      console.log('Verified encrypted mirror:',mirror)
    }
  }else{
    const output=mode==='export'?path.join(home,'restore-'+id):null
    if(output)fs.mkdirSync(output,{mode:0o700})
    await verify(dir,output)
    if(output)console.log('Private plaintext export:',output)
  }
  console.log('Archive:',dir,'\nKeep the separate key safe:',keyPath)
}catch(e){
  console.error('Backup or recovery failed at',stage,e.code||e.name)
  process.exitCode=1
}finally{if(mode==='backup')await database().end()}
