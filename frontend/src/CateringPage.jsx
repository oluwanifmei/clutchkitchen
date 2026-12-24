import {api} from './store'
import {useRef,useState,useEffect} from 'react'
import {ArrowRight,ArrowDownRight,ChevronLeft,ChevronRight,Copy,X,Minus,Plus,Users} from 'lucide-react'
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
  const [notice,setNotice]=useState('')
  const minimum=packages.find(p=>p[0]===choice)?.[3]||1
  const preview=useRef(null)
  const signature=JSON.stringify(packages)
  useEffect(()=>{
    if(choice!==custom&&!packages.some(p=>p[0]===choice))choose(custom)
    if(preview.current?.open){preview.current.close();setPayload(null)}
  },[signature])
  const [payload,setPayload]=useState(null)
  const [sending,setSending]=useState(false)
  async function send(){
    setSending(true)
    try{
      const result=await api('catering-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      setNotice('Request received · '+result.reference+'. The kitchen must confirm availability.')
      setPayload(null)
    }catch{setNotice('Submission unavailable. Check the details or copy the request.')}
    finally{setSending(false)}
  }
  function prepare(e){
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const {Service,Notes,...details}=Object.fromEntries(data)
    setPayload({...details,Notes:['Service: '+Service,Notes.trim()].filter(Boolean).join('\n')})
    const lines=Array.from(data).filter(([,value])=>value.trim()).map(([key,value])=>key+': '+value.trim())
    setDraft(['Hello Clutch Kitchen, could you confirm availability and send a catering quote?',...lines].join('\n'))
    setNotice('')
    preview.current.showModal()
  }
  async function copy(){
    try{
      await navigator.clipboard.writeText(draft)
      setNotice('Copied. Paste it into your conversation with Clutch Kitchen.')
    }catch{setNotice('Select the message above and copy it manually.')}
  }
  return <main id="top" className="events">
    <div className="event-hero"><section><div className="event-copy">
      <div className="label">Event catering</div>
      <h1>FEED THE<br/><span>WHOLE CREW.</span></h1>
      <p>From a team lunch to a packed party, put together a menu for your guests.</p>
      <a className="cta" href="#packages">Explore packages <ArrowDownRight/></a>
      <a className="direct" href="#quote">Request a quote</a>
    </div><img className="event-table" src="/sharing.jpg" alt="A sharing platter of wraps, sides and dips"/></section></div>
    <section id="packages">
      <h2>Event <em>packages</em></h2>
      <p>{packages.length?'Choose a starting menu or request a custom spread.':'Tell us what you’d like and we’ll put together a custom menu.'}</p>
      <div className="package-grid">{packages.map(([name,,desc,count,image])=>
        <div key={name} className={choice===name?"package selected":"package"}>
          <img src={image} alt=""/>
          <div><small><Users size={16}/>From {count} guests</small>
          <h3>{name}</h3><p>{desc}</p>
          <a href="#quote" onClick={()=>{choose(name);setGuests(String(count))}}>{choice===name?"Selected":"Choose package"} <ArrowRight size={18}/></a></div>
        </div>)}</div>
    </section>
    <Gallery/>
    <div className="quote-wrap"><section id="quote">
      <div><div className="label">Your event</div><h2>Let’s plan <em>your spread</em></h2>
        <p>Tell us about your guests, venue and menu.</p>
        <ol><li>Review and send your request.</li><li>We check availability and contact you with a quote.</li><li>Agree on the details with the kitchen to confirm your booking.</li></ol>
      </div>
      <form onSubmit={prepare}>
        <label>Package<select name="Package" value={choice} onChange={e=>{
          const name=e.target.value
          choose(name)
          setGuests(String(Math.max(Number(guests),packages.find(p=>p[0]===name)?.[3]||1)))
        }}>
          {[custom,...packages.map(p=>p[0])].map(n=><option key={n}>{n}</option>)}
        </select></label>
        <div>Guests {minimum>1&&<small>(min. {minimum})</small>}<div className="guest-count">
          <button type="button" aria-label="One fewer guest" disabled={Number(guests)<=minimum} onClick={()=>setGuests(String(Number(guests)-1))}><Minus size={18}/></button>
          <input aria-label="Guests" required name="Guests" type="number" min={minimum} step="1" value={guests} onChange={e=>setGuests(e.target.value)}/>
          <button type="button" aria-label="One more guest" onClick={()=>setGuests(String(Number(guests)+1))}><Plus size={18}/></button>
        </div></div>
        <label>Event date<input required type="date" min={today()} name="Date" onFocus={e=>e.target.min=today()}/></label>
        <label>Event type<input name="Event" placeholder="Birthday, office lunch…" required pattern=".*\S.*"/></label>
        <label className="wide">Venue or area<input name="Location" required pattern=".*\S.*" placeholder="Neighbourhood, city or venue"/></label>
        <label>Full name<input name="Name" autoComplete="name" required pattern=".*\S.*"/></label>
        <label>Phone number<input name="Phone" type="tel" autoComplete="tel" required pattern="(?:0|\+234)\s*[789](?:\s*\d){9}" title="Nigerian mobile number e.g. 08012345678" placeholder="0801 234 5678"/></label>
        <label className="wide">Service needed<select name="Service">
          <option>Discuss with the kitchen</option><option>Pickup</option><option>Delivery to venue</option><option>On-site service enquiry</option>
        </select></label>
        <label className="wide">Menu preferences and notes (optional)<textarea name="Notes" placeholder="Risky Burger, Shawarma, Noodles, Zobo, dietary needs or serving time"/></label>
        <small className="wide">A quote request does not reserve your date.</small>
        <button className="cta wide">Review quote request <ArrowRight size={18}/></button>
      </form>
      <dialog ref={preview} aria-label="Quote request">
        <button aria-label="Edit request" className="float-right" onClick={()=>preview.current.close()}><X/></button>
        <h3>Quote <em>request</em></h3>
        <p className="whitespace-pre-wrap break-words">{draft}</p>
        <small>Sending shares your details with the kitchen for review. Your date is not yet reserved.</small>
        {payload&&<button className="cta" disabled={sending} onClick={send}>Send request</button>}<button onClick={copy}><Copy size={18}/> Copy request</button>
        <div role="status">{notice}</div>
      </dialog>
    </section></div>
  </main>
}
