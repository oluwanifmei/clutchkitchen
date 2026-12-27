export const api=(path,options={})=>fetch((import.meta.env.VITE_API_URL||'')+'/api/'+path,{signal:AbortSignal.timeout(10000),...options}).then(r=>{
  if(!r.ok)throw Error(String(r.status))
  return r.json()
})
export const staticPreview=import.meta.env.VITE_STATIC_PREVIEW==='true'
export const config={fees:{},online:false,test:false,bankReady:false,profile:{},reviews:[]}
let last,loading
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('ck-catalog'):null
export function notifyStore(){channel?.postMessage('changed')}
export function watchStore(update){
  if(staticPreview)return ()=>{}
  const refresh=()=>{if(!document.hidden)update()}
  const timer=setInterval(refresh,15000)
  const reconnect=!config.online?setTimeout(refresh,1500):null
  window.addEventListener('online',refresh)
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  channel?.addEventListener('message',refresh)
  return ()=>{
    clearInterval(timer)
    clearTimeout(reconnect)
    window.removeEventListener('online',refresh)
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
    items.forEach((item,idx)=>{if(!item)return;item.id=item.id??idx+1;item.available=true;if(item.featured===undefined)item.featured=[1,5,8].includes(idx)})
    config.fees={'UI':800,'Within Agbowo':800,Bodija:1500,Ojoo:1500,Ajibode:1500,Dugbe:2200}
    config.profile={
      location:'Sample pickup location (preview mode)',
      service_areas:Object.keys(config.fees).join(', '),
      opening_hours:'Mon–Sat · Preview hours'
    }
    return false
  }
  let data
  const early=window.ckStoreRequest
  delete window.ckStoreRequest
  try{
    data=early?await early:await api('storefront',{cache:'no-store',signal:AbortSignal.timeout(timeout)})
    if(!data)throw Error('Storefront unavailable')
  }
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
  Object.assign(config,{online:true,fees:data.fees||{},stories:data.stories||[],offers:data.offers||[],kitchen:data.kitchen,profile:data.profile,test:Boolean(data.test),bankReady:Boolean(data.bankReady),reviews:Array.isArray(data.reviews)?data.reviews:[]})
  // Keep original bag slots stable when products are removed or reactivated.
  const original=[2,1,3,4]
  items.forEach(item=>{if(item)item.available=false})
  for(const p of data.products){
    const slot=original.includes(p.id)?original.indexOf(p.id):p.id-1
    const optLabel=({
      'Risky Burger':'Free request (cream / spice)',
      'Shawarma':'Free request',
      'Noodles':p.name==='Single Egg'?'Preparation':'Free request (spicy / veggies)',
      'Zobo':'Serving'
    })[p.category]||'Selection'
    items[slot]={id:p.id,name:p.name,price:p.price,desc:p.description,image:p.image_url?.startsWith('/api/')?(import.meta.env.VITE_API_URL||'')+p.image_url:p.image_url,
      category:p.category,available:true,featured:p.is_featured,choices:['Regular'],extras:{},
      option:optLabel,...p.options}
  }
  packages.splice(0,packages.length,...data.packages.map(p=>[
    p.name,'Catering',p.description,p.guests_min||1,
    ({1:'/risky-burger.jpg',2:'/5.jpg',3:'/noodles.jpg'})[p.id]||'/5.jpg',p.id,p.guests_max,p.price
  ]))
  return true
}
