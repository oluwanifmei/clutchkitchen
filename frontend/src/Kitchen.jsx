import {useState} from 'react'
import {Sun,Moon,Clock3,Pause,Play,SlidersHorizontal,Check,ChevronDown} from 'lucide-react'
import {config,notifyStore} from './store'
import './kitchen.css'

const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const shift=['08:00','21:00']


function ShiftTime({day,closing,time,onChange}){
  const [hour,minute]=time.split(':').map(Number)
  const period=hour>=12?'PM':'AM'
  const label=day+(closing?' closes':' opens')
  const pad=n=>String(n).padStart(2,'0')
  function set(h,m,p){
    onChange(pad(h%12+(p==='PM'?12:0))+':'+pad(m))
  }
  return <div className="k-clock" role="group" aria-label={label}>
    <span>{closing?'Closes':'Opens'}</span>
    <div className="k-digits">
      <select aria-label={label+' hour'} value={hour%12||12} onChange={e=>set(+e.target.value,minute,period)}>
        {Array.from({length:12},(_,i)=><option key={i}>{i+1}</option>)}
      </select>:
      <select aria-label={label+' minute'} value={minute} onChange={e=>set(hour,+e.target.value,period)}>
        {Array.from({length:60},(_,i)=><option key={i} value={i}>{pad(i)}</option>)}
      </select>
    </div>
    {['AM','PM'].map(p=><button type="button" key={p} aria-label={label+' '+p}
      aria-pressed={period===p} onClick={()=>set(hour,minute,p)}>{p}</button>)}
  </div>
}

export function KitchenStatus({status=config.online?config.kitchen:null}){
  if(!status)return null
  const hours=status.hours?.match(/^Every day (.+?) – (.+)$/)
  return <div className="k-status" role="status" data-open={status.accepting}>
    <strong><i/>{status.label}</strong>
    {status.detail&&<span>{status.detail}{!status.paused?' WAT':''}</span>}
    {hours&&<div className="k-daily"><b>Daily</b><span><Sun size={14}/>{hours[1]}</span>–<span><Moon size={14}/>{hours[2]}</span></div>}
    {status.accepting&&status.minutes&&<span><Clock3 size={15}/>About {status.minutes} min prep after payment confirmation</span>}
  </div>
}

export function KitchenControls({kitchen,request,onChange,expanded=false,stale}){
  const {data,status}=kitchen
  const [draft,setDraft]=useState(null)
  const [open,toggle]=useState(expanded)
  const [busy,wait]=useState(false)
  const [message,say]=useState('')
  const values=draft||data
  const outdated=draft&&draft.revision!==data.revision
  function update(fields){setDraft({...values,...fields});say('')}
  function changeDay(index,value){
    update({days:values.days.map((day,i)=>i===index?value:day)})
  }
  async function save(pause){
    if(busy)return
    wait(true);say('')
    try{
      const result=await request('kitchen',pause?{...data,paused:!data.paused}:values)
      if(pause&&draft)setDraft({...draft,revision:result.data.revision,paused:result.data.paused})
      else setDraft(null)
      onChange(result)
      notifyStore()
      say(pause?(result.data.paused?'New orders paused. Existing orders continue.':'Pause removed. '+result.status.label+'.'):'Kitchen settings saved.')
    }catch(err){
      say(err.message==='409'?'Settings changed elsewhere. Refresh to load the latest version.':err.message==='400'?'Check for overlapping times, equal start and end times, or an empty week.':'Could not save. Check your connection and try again.')
    }finally{wait(false)}
  }
  return <div className="k-control">
    <div className="k-toolbar">
      <div><div className="k-cap">Kitchen availability</div><KitchenStatus status={status}/></div>
      <div className="k-actions">
        <button type="button" disabled={busy||stale||outdated} onClick={()=>save(true)}>
          {data.paused?<Play size={16}/>:<Pause size={16}/>}{data.paused?'Resume orders':'Pause orders'}
        </button>
        <button type="button" aria-expanded={open} onClick={()=>toggle(!open)}><SlidersHorizontal size={16}/>Hours & prep<ChevronDown size={15}/></button>
      </div>
    </div>
    {open&&<form className="k-editor" onSubmit={e=>{e.preventDefault();save(false)}}>
      <fieldset disabled={busy||stale||!!outdated}>
        <label className="k-estimate">Preparation time
          <span><input type="number" min="1" max="240" placeholder="Off" value={values.minutes??''}
            onChange={e=>update({minutes:e.target.value===''?null:Number(e.target.value)})}/> min</span>
        </label>
        <div className="k-note">Prep starts after payment confirmation. Leave blank to hide it. Delivery time is separate.</div>
        <label className="k-auto"><input type="checkbox" checked={values.automatic} onChange={e=>update({automatic:e.target.checked})}/>Use weekly opening hours</label>
        <div className="k-note">{values.automatic?'Ibadan time (WAT). An earlier closing time means the following day.':'Orders are accepted at all hours unless paused.'}</div>
        {values.automatic&&<div className="k-week">
          {weekdays.map((day,i)=>{
            const pair=values.days[i]
            return <div className="k-day" key={day}>
              <label><input type="checkbox" checked={!!pair} onChange={e=>changeDay(i,e.target.checked?shift:null)}/>{day}</label>
              {pair?<div className="k-shift">{pair.map((time,j)=><ShiftTime key={j} day={day} closing={!!j} time={time}
                onChange={value=>changeDay(i,pair.map((t,k)=>j===k?value:t))}/>)}
                {pair[1]<pair[0]&&<small>Closes next day</small>}
              </div>:<span>Closed</span>}
            </div>
          })}
        </div>}
      </fieldset>
      <div className="k-actions">
        <button disabled={!draft||busy||stale||outdated}><Check size={17}/>{busy?'Saving…':'Save hours & prep'}</button>
        {draft&&<button type="button" disabled={busy} onClick={()=>{setDraft(null);say('')}}>Discard changes</button>}
      </div>
    </form>}
    {(outdated||message)&&<div className="k-response" role="status">{outdated?'Settings changed elsewhere. Discard changes to load the latest version.':message}</div>}
  </div>
}
