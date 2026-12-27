import {PolicyNotice} from './Policies'
import WhatsAppDraft from './WhatsAppDraft'
import {money} from './MenuPage'
import {api,config} from './store'
import {useRef,useState,useEffect} from 'react'
import {ArrowRight,ArrowDownRight,ChevronLeft,ChevronRight,Copy,X,Minus,Plus,Users,CalendarDays,Check,PartyPopper,Utensils,UserRound} from 'lucide-react'
import './catering.css'

export const packages=[
  ['The lunch break','Office lunches','A lunch spread built around Risky Burger and Noodles, with chilled Zobo.',10,'/risky-burger.jpg'],
  ['The birthday spread','Birthday parties','Choose Risky Burger, Shawarma and Noodles, with chilled Zobo for your guests.',25,'/5.jpg'],
  ['The big gathering','Large celebrations','Build a crowd-sized spread from Risky Burger, Shawarma, Noodles and Zobo.',50,'/noodles.jpg']
]
const photos=[['/risky-burger.jpg','Risky Burger'],['/5.jpg','Shawarma'],['/noodles.jpg','Noodles'],['/zobo.jpg','Chilled Zobo'],['/10.jpg','Loaded Shawarma'],['/22.jpg','Toast Bread']]
const custom='Build your own'
function today(){
  return new Date().toLocaleDateString('sv-SE',{timeZone:'Africa/Lagos'})
}

function Gallery(){
  const viewer=useRef(null)
  const [index,setIndex]=useState(0)
  const [photo,name]=photos[index]
  function move(by){setIndex(i=>(i+by+photos.length)%photos.length)}
  return <section className="food-gallery">
    <h2>From the <em>kitchen</em></h2>
    <p>Sample photography · Select a dish for a closer look.</p>
    <div className="photo-grid">{photos.map(([id,title],i)=>
      <button key={id} aria-label={title} onClick={()=>{setIndex(i);viewer.current.showModal()}}>
        <img loading="lazy" src={id} alt={title}/><Plus size={18}/>
      </button>)}</div>
    <dialog ref={viewer} aria-label="Food gallery" onKeyDown={e=>{
      if(e.key==='ArrowLeft')move(-1)
      if(e.key==='ArrowRight')move(1)
    }}>
      <button className="gallery-close" aria-label="Close gallery" onClick={()=>viewer.current.close()}><X/></button>
      <img src={photo} alt={name}/>
      <div><button aria-label="Previous photo" onClick={()=>move(-1)}><ChevronLeft/></button>
        <b aria-live="polite">{name}</b>
        <button aria-label="Next photo" onClick={()=>move(1)}><ChevronRight/></button></div>
    </dialog>
  </section>
}

export default function CateringPage(){
  const [choice,choose]=useState(custom)
  const [guests,setGuests]=useState('25')
  const [draft,setDraft]=useState('')
  const [receipt,setReceipt]=useState('')
  const [summary,setSummary]=useState([])
  const form=useRef(null)
  const selected=packages.find(p=>p[0]===choice)
  const maximum=selected?.[6]??2147483647
  function selectPackage(name){
    if(receipt)resetRequest()
    choose(name)
    const pkg=packages.find(p=>p[0]===name)
    const min=pkg?.[3]||1
    setGuests(String(Math.min(pkg?.[6]??2147483647,Math.max(Number(guests)||1,min))))
  }
  function resetRequest(){
    form.current.reset()
    setGuests('25')
    choose(custom)
    setReceipt('')
    setNotice('')
    setDraft('')
    setSummary([])
  }
  const [notice,setNotice]=useState('')
  const minimum=packages.find(p=>p[0]===choice)?.[3]||1
  const preview=useRef(null)
  const signature=JSON.stringify(packages)
  useEffect(()=>{
    if(choice!==custom&&!packages.some(p=>p[0]===choice))choose(custom)
    if(preview.current?.open&&!sending&&!receipt){preview.current.close();setPayload(null)}
  },[signature])
  const [payload,setPayload]=useState(null)
  const [sending,setSending]=useState(false)
  async function send(){
    if(sending||!payload)return
    setNotice('')
    setSending(true)
    try{
      const result=await api('catering-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      setReceipt(result.reference)
      preview.current.scrollTop=0
      setPayload(null)
    }catch(err){setNotice(err.message==='409'?'Package availability or guest limits changed. Edit your request and check the guest count.':'Submission unavailable. Check the details or copy the request.')}
    finally{setSending(false)}
  }
  function prepare(e){
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const {Service,Notes,...details}=Object.fromEntries(data)
    setSummary(Array.from(data).filter(([,value])=>value.trim()))
    setPayload({...details,Notes:['Service: '+Service,Notes.trim()].filter(Boolean).join('\n')})
    const lines=Array.from(data).filter(([,value])=>value.trim()).map(([key,value])=>key+': '+value.trim())
    setDraft(['Hello Clutch Kitchen, could you confirm availability and send a catering quote?',...lines].join('\n'))
    setNotice('')
    preview.current.showModal()
    preview.current.scrollTop=0
  }
  async function copy(){
    try{
      await navigator.clipboard.writeText(receipt?receipt+'\n'+draft:draft)
      setNotice('Request details copied.')
    }catch{setNotice('Select the request details and copy them manually.')}
  }
  return <main id="top" className="events">
    <div className="event-hero"><section><div className="event-copy">
      <div className="label">Event catering</div>
      <h1>FEED THE<br/><span>WHOLE CREW.</span></h1>
      <p>From a team lunch to a packed party, put together a menu for your guests.</p>
      <a className="cta" href="#packages">Explore packages <ArrowDownRight/></a>
      <a className="direct" href="#quote" onClick={()=>{if(receipt)resetRequest()}}>Request a quote</a>
    </div><div className="event-photo"><img className="event-table" src="/sharing.jpg" alt="A sharing platter of wraps, sides and dips"/><div className="event-stamp"><PartyPopper size={22}/> Tailored to your guest list</div></div></section></div>
    <section id="packages">
      <div className="label">Menus for every occasion</div>
      <h2>Event <em>packages</em></h2>
      <p>{packages.length?'Choose a starting menu or request a custom spread.':'Tell us what you’d like and we’ll put together a custom menu.'}</p>
      <div className="party-sizes" role="group" aria-label="Party size">
        <span><Users size={18}/> Your guest list</span>
        {[10,25,50,100].map(n=><button key={n} aria-pressed={Number(guests)===n} onClick={()=>{setGuests(String(n));if(minimum>n||n>maximum)choose(custom)}}>{n}</button>)}
        <a href="#quote" onClick={()=>selectPackage(custom)}>Custom event <ArrowRight size={16}/></a>
      </div>
      <div className="package-grid">{packages.map(([name,,desc,count,image,,max,price])=>
        <div key={name} className={choice===name?"package selected":"package"}>
          <img src={image} alt=""/>
          <div><small><Users size={16}/>{max?count+'–'+max:'From '+count} guests</small>
          <h3>{name}</h3><p>{desc}</p>
          {price&&<strong style={{marginBottom:16}}>From {money(price)} per package</strong>}
          <a href="#quote" onClick={()=>selectPackage(name)}>{choice===name?"Selected":max&&Number(guests)>max?"Choose for "+max+" guests":Number(guests)<count?"Choose for "+count+"+ guests":"Choose package"} {choice===name?<Check size={18}/>:<ArrowRight size={18}/>}</a></div>
        </div>)}</div>
    </section>
    <Gallery/>
    <div className="quote-wrap"><section id="quote">
      <div><div className="label">Your event</div><h2>Let’s plan <em>your spread</em></h2>
        <div className="event-plan" aria-live="polite">
          <img key={choice} src={selected?.[4]||'/sharing.jpg'} alt=""/>
          <div><small>YOUR SELECTION</small><strong>{choice}</strong><span>{guests||'—'} guests · {selected?.[7]?'From '+money(selected[7]):'Price by quote'}</span></div>
        </div>
        <ol><li>Review and send your request.</li><li>We check availability and contact you with a quote.</li><li>Agree on the details with the kitchen to confirm your booking.</li></ol>
      </div>
      {receipt&&<div className="event-success"><Check size={32}/><h3>Request received</h3><b>{receipt}</b><p>The kitchen will contact you to discuss availability and pricing. Your date is not yet reserved.</p><button onClick={resetRequest}>Plan another event</button></div>}
      <form hidden={!!receipt} ref={form} onSubmit={prepare}>
        <h3 className="wide"><CalendarDays size={21}/> Event details</h3>
        <label>Package<select name="Package" value={choice} onChange={e=>{
          selectPackage(e.target.value)
        }}>
          {[custom,...packages.map(p=>p[0])].map(n=><option key={n}>{n}</option>)}
        </select></label>
        <div>Guests {selected?.[6]?<small>({minimum}–{maximum})</small>:minimum>1&&<small>(min. {minimum})</small>}<div className="guest-count">
          <button type="button" aria-label="One fewer guest" disabled={Number(guests)<=minimum} onClick={()=>setGuests(String(Number(guests)-1))}><Minus size={18}/></button>
          <input aria-label="Guests" required name="Guests" type="number" min={minimum} max={maximum} step="1" value={guests} onChange={e=>setGuests(e.target.value)}/>
          <button type="button" aria-label="One more guest" disabled={Number(guests)>=maximum} onClick={()=>setGuests(String(Number(guests)+1))}><Plus size={18}/></button>
        </div></div>
        <label>Event date<input required type="date" min={today()} name="Date" onFocus={e=>e.target.min=today()}/></label>
        <label>Event type<input name="Event" placeholder="Birthday, office lunch…" required pattern=".*\S.*"/></label>
        <label className="wide">Venue or area<input name="Location" required pattern=".*\S.*" placeholder="Neighbourhood, city or venue"/></label>
        <h3 className="wide"><UserRound size={21}/> Contact details</h3>
        <label>Full name<input name="Name" autoComplete="name" required pattern=".*\S.*"/></label>
        <label>Phone number<input name="Phone" type="tel" autoComplete="tel" required pattern="(?:0|\+234)\s*[789](?:\s*\d){9}" title="Nigerian mobile number e.g. 08012345678" placeholder="0801 234 5678"/></label>
        <label className="wide">Email for updates (optional)<input name="Email" type="email" maxLength={254} autoComplete="email" placeholder="you@example.com"/></label>
        <h3 className="wide"><Utensils size={21}/> Food &amp; service</h3>
        <label className="wide">Service needed<select name="Service">
          <option>Discuss with the kitchen</option><option>Pickup</option><option>Delivery to venue</option><option>On-site service enquiry</option>
        </select></label>
        <label className="wide">Menu preferences and notes (optional)<textarea name="Notes" placeholder="Risky Burger, Shawarma, Noodles, Zobo, dietary needs or serving time"/></label>
        <small className="wide">A quote request does not reserve your date.</small>
        <button className="cta wide">Review quote request <ArrowRight size={18}/></button>
      </form>
      <dialog ref={preview} aria-label="Quote request" onCancel={e=>{if(sending)e.preventDefault()}}>
        <button disabled={sending} aria-label="Close" className="quote-close" onClick={()=>preview.current.close()}><X size={20}/></button>
        <div className="label">Clutch Kitchen · Catering</div>
        <h3>{receipt?'Request received':<>Review your <em>request</em></>}</h3>
        {receipt&&<div className="quote-ref" role="status"><Check/> Reference {receipt}</div>}
        <dl>{summary.map(([key,value])=><div key={key}><dt>{key==='Location'?'Venue':key}</dt><dd>{key==='Date'?new Date(value+'T12:00:00').toLocaleDateString('en-GB',{dateStyle:'long'}):value}</dd></div>)}</dl>
        <small>{receipt?'We’ll contact you to discuss availability and pricing. Your date is not yet reserved.':'We’ll check availability and contact you with a quote. Sending this request does not reserve your date.'}</small>
        {payload&&<PolicyNotice order/>}{payload?<button className="cta" disabled={sending} onClick={send}>{sending?'Sending…':'Send request'} <ArrowRight size={18}/></button>:<button className="cta" onClick={()=>preview.current.close()}>Done</button>}
        {receipt&&<WhatsAppDraft phone={config.profile.public_whatsapp} text={'Hello Clutch Kitchen, I’d like to discuss catering enquiry '+receipt+'.'}>Discuss on WhatsApp</WhatsAppDraft>}
        <div className="quote-actions">{payload&&<button disabled={sending} onClick={()=>preview.current.close()}>Edit request</button>}<button onClick={copy}><Copy size={16}/> Copy request</button></div>
        <div role="status">{notice}</div>
      </dialog>
    </section></div>
  </main>
}
