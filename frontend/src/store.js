export const api=(path,options={})=>fetch((import.meta.env.VITE_API_URL||'')+'/api/'+path,{signal:AbortSignal.timeout(10000),...options}).then(r=>{
  if(!r.ok)throw Error(String(r.status))
  return r.json()
})
export const staticPreview=import.meta.env.VITE_STATIC_PREVIEW==='true'
export const config={online:false,test:false,bankReady:false,profile:{}}
let last,loading
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('ck-catalog'):null
export function notifyStore(){channel?.postMessage('changed')}
export function watchStore(update){
  if(staticPreview)return ()=>{}
  const refresh=()=>{if(!document.hidden)update()}
  const timer=setInterval(refresh,15000)
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  channel?.addEventListener('message',refresh)
  return ()=>{
    clearInterval(timer)
    window.removeEventListener('focus',refresh)
    document.removeEventListener('visibilitychange',refresh)
    channel?.removeEventListener('message',refresh)
  }
}
export async function loadStore(items,packages,timeout){
  if(loading)return loading
  loading=refresh(items,packages,timeout).finally(()=>{loading=null})
  return loading
}
async function refresh(items,packages,timeout=10000){
  if(staticPreview){
    // GitHub Pages has no backend API; keep built-in sample menu & packages visible for design preview.
    items.forEach((item,idx)=>{item.id=item.id??idx+1;item.available=true;item.featured=idx<2})
    config.profile={
      location:'Sample pickup location (preview mode)',
      service_areas:'Sample delivery areas (preview mode)',
      opening_hours:'Mon–Sat · Preview hours'
    }
    return false
  }
  let data
  try{ data=await api('storefront',{cache:'no-store',signal:AbortSignal.timeout(timeout)}) }
  catch{
    const changed=config.online
    config.online=false
    config.test=false
    if(!last){items.length=0;packages.length=0}
    return changed
  }
  const fingerprint=JSON.stringify(data)
  if(last===fingerprint&&config.online)return false
  last=fingerprint
  Object.assign(config,{online:true,profile:data.profile,test:Boolean(data.test),bankReady:Boolean(data.bankReady)})
  // Keep original bag slots stable when products are removed or reactivated.
  const original=[2,1,3,4]
  items.forEach(item=>item.available=false)
  for(const p of data.products){
    const slot=original.includes(p.id)?original.indexOf(p.id):p.id-1
    items[slot]={id:p.id,name:p.name,price:p.price,desc:p.description,image:p.image_url,
      category:p.category,available:true,featured:p.is_featured,choices:['Regular'],extras:{},
      option:({1:'Heat level',2:'Heat level',3:'Toast level',4:'Finish'})[p.id]||'Selection',...p.options}
  }
  packages.splice(0,packages.length,...data.packages.map(p=>[
    p.name,'Catering',p.description,p.guests_min||1,({1:22,2:3,3:33})[p.id]||5,p.id
  ]))
  return true
}
