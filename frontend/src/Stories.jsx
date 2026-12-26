import {useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,Play,Plus,X,Clapperboard} from 'lucide-react'
import {api,config,notifyStore} from './store'
import {money} from './MenuPage'
import './stories.css'

const media=s=>(import.meta.env.VITE_API_URL||'')+'/api/stories/'+s.id
const video=s=>s.mime.startsWith('video/')
function Thumbnail({s}){
  return <span className="ck-ring">{video(s)?<><img alt="" src={s.food.image}/><Play size={28} fill="white"/></>:<img loading="lazy" alt="" src={media(s)}/>}</span>
}

export default function Stories({available,addMeal}){
  const dialog=useRef(null),start=useRef(0)
  const [id,show]=useState(null)
  const list=(config.online?config.stories||[]:[]).map(s=>({...s,food:available.find(p=>p.id===s.product_id)})).filter(s=>s.food)
  const index=list.findIndex(s=>s.id===id),s=list[index]
  useEffect(()=>{
    if(s)dialog.current.showModal()
    else if(id)show(null)
  },[id,!!s])
  function move(n){show(list[(index+n+list.length)%list.length].id)}
  if(!list.length)return null
  return <section className="ck-stories" aria-label="Clutch Stories">
    <div><small>FROM THE KITCHEN</small><strong>Clutch <em>Stories</em></strong></div>
    <div className="ck-reel">{list.map(item=><button key={item.id} onClick={()=>show(item.id)}>
      <Thumbnail s={item}/><span>{item.caption}</span></button>)}</div>
    <dialog ref={dialog} className="ck-view" aria-label="Clutch Stories" onClose={()=>show(null)}
      onKeyDown={e=>{if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)}}>
      {s&&<div key={id} onTouchStart={e=>start.current=e.touches[0].clientX}
        onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>55)move(dx<0?1:-1)}}>
        <div className="ck-head"><b>Clutch Stories · {index+1} / {list.length}</b><button aria-label="Close story" onClick={()=>dialog.current.close()}><X/></button></div>
        <div className="ck-frame">
          {video(s)?<video controls playsInline autoPlay muted src={media(s)}/>:<img src={media(s)} alt={s.caption}/>}
          {list.length>1&&<><button aria-label="Previous story" onClick={()=>move(-1)}><ChevronLeft/></button>
          <button aria-label="Next story" onClick={()=>move(1)}><ChevronRight/></button></>}
        </div>
        <div className="ck-order"><strong>{s.caption}</strong><span>{s.food.name} · Standard serving</span>
          <button onClick={()=>{dialog.current.close();addMeal([s.food.i])}}><Plus size={19}/> Add to bag · {money(s.food.price)}</button>
        </div>
      </div>}
    </dialog>
  </section>
}

export function StoryManager({db,update,request}){
  const [file,pick]=useState(null),[url,preview]=useState(''),[busy,lock]=useState(false),[msg,say]=useState('')
  const [ready,setReady]=useState(false)
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
  async function save(action,id,form){
    if(busy||action==='remove'&&!confirm('Remove this story from the homepage?'))return
    lock(true)
    say('Saving…')
    try{
      if(form){
        const params=new URLSearchParams({product:form.elements.product.value,caption:form.elements.caption.value.trim()})
        await api('admin/stories?'+params,{method:'POST',credentials:'include',headers:{'X-Clutch':'storefront','Content-Type':file.type},body:file,signal:AbortSignal.timeout(60000)})
        preview('')
        form.reset()
        pick(null)
      }else await request('stories/manage',{action,id})
      notifyStore()
      say(form?'Story published.':'Stories updated.')
      update(await request('dashboard').catch(()=>db))
    }catch{say('Couldn’t save. Check the file, dish availability and connection.')}
    finally{lock(false)}
  }
  const invalid=()=>{setReady(false);say('This file can’t be previewed. Try a different photo or clip.')}
  return <div className="ck-studio">
    <form onSubmit={e=>{e.preventDefault();if(file&&ready)save(null,null,e.currentTarget)}}>
      <div className="ck-preview">{url&&file?file.type.startsWith('video/')?
        <video src={url} playsInline controls muted key={url} onLoadedMetadata={e=>setReady(e.currentTarget.videoWidth>0)} onError={invalid}/>:
        <img key={url} alt="Story preview" src={url} onLoad={()=>setReady(true)} onError={invalid}/>:<><Clapperboard size={40}/>Your story preview</>}</div>
      <fieldset disabled={busy}>
        <h2>Clutch Stories</h2>
        <span>Publish a photo or short clip to the homepage. Stories stay up until removed.</span>
        <label>Photo or video · 4 MB max<input required type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={e=>{
          const f=e.target.files[0]
          preview('')
          setReady(false)
          say('')
          if(f&&(f.size>4194304||!['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(f.type))){
            say('Choose JPG, PNG, WebP, MP4 or WebM up to 4 MB.')
            e.target.value=''
            pick(null)
          }else{pick(f);if(f)preview(URL.createObjectURL(f))}
        }}/></label>
        <label>Story caption<input name="caption" required pattern=".*\S.*" maxLength={60} placeholder="Fresh off the grill"/></label>
        <label>Order this dish<select name="product" required defaultValue=""><option disabled value="">Choose a dish</option>
          {db.products.filter(p=>p.available).map(p=><option key={p.id} value={p.id}>{p.name} · {money(p.price)}</option>)}</select></label>
        <button disabled={!file||!ready}>Publish story</button>
      </fieldset>
    </form>
    <p role="status">{msg}</p>
    {(db.stories||[]).map((s,i)=>{
      const food=db.products.find(p=>p.id===s.product_id)
      return <article key={s.id}>
        {food?.available&&<Thumbnail s={{...s,food}}/>}
        <div><b>{s.caption}</b><br/>{food?.name} · {food?.available?'Live':'Hidden while unavailable'}</div>
        {i>0&&<button disabled={busy} onClick={()=>save('first',s.id)}>Move first</button>}
        <button disabled={busy} onClick={()=>save('remove',s.id)}>Remove</button>
      </article>
    })}
  </div>
}
