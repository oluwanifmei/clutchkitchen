// Only the kitchen API has the token. Never expose Storage credentials to a browser.
const base=Deno.env.get('SUPABASE_URL')!
const key=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const auth:Record<string,string>={apikey:key}
if(!key.startsWith('sb_secret_'))auth.Authorization='Bearer '+key
let token='',until=0
async function authorized(value:string|null){
  if(!value||!/^[a-f0-9-]{72}$/.test(value))return false
  if(Date.now()>until){
    const result=await fetch(base+'/rest/v1/ck_media_access?select=token',{headers:auth})
    if(!result.ok)return false
    token=(await result.json())[0].token
    until=Date.now()+60000
  }
  return value===token
}
Deno.serve(async req=>{
  if(!await authorized(req.headers.get('x-kitchen-media')))return new Response(null,{status:403})
  const params=new URL(req.url).searchParams
  const bucket=params.get('bucket')||'',file=params.get('file')||''
  if(!['ck-menu','ck-stories','ck-receipts'].includes(bucket)||!/^[0-9a-f-]{36}$/.test(file))return new Response(null,{status:400})
  const headers={...auth}
  const method=req.method
  if(!['POST','GET','DELETE'].includes(method))return new Response(null,{status:405})
  if(method==='POST')headers['Content-Type']=req.headers.get('content-type')||'application/octet-stream'
  const url=base+'/storage/v1/object/'+(method==='GET'?'authenticated/':'')+bucket+'/'+file
  const r=await fetch(url,{method,headers,body:method==='POST'?req.body:undefined})
  if(method==='GET'&&r.ok)return new Response(r.body,{headers:{'Cache-Control':'private, no-store','Content-Type':'application/octet-stream'}})
  await r.body?.cancel()
  return new Response(null,{status:r.status})
})
