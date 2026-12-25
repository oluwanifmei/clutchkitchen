import {useState,useRef} from 'react'
import {Star,X,MessageSquareHeart} from 'lucide-react'
import {api,config,staticPreview} from './store'

const topics=[
  ['food','Food & taste'],
  ['delivery','Delivery'],
  ['service','Service'],
  ['catering','Catering'],
  ['website','Website'],
  ['other','Something else']
]

const mood={
  1:'Not great — let’s fix that',
  2:'Could be better',
  3:'Pretty decent',
  4:'Really enjoyed it!',
  5:'Absolutely loved it!'
}

export default function FeedbackButton({label='Leave feedback',orderReference='',userName=''}){
  const dialog=useRef(null)
  const [rating,setRating]=useState(5)
  const [topic,setTopic]=useState('food')
  const [name,setName]=useState(userName||'')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [reply,setReply]=useState('')
  const [error,setError]=useState('')

  const waDigits=(config.profile?.public_whatsapp||'').replace(/\D/g,'').replace(/^0/,'234')
  const waHref=waDigits.length>=10
    ?`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hi Clutch Kitchen! Feedback (${rating}/5 · ${topic})${orderReference?` for ${orderReference}`:''}: ${message}`)}`
    :null

  async function submit(e){
    e.preventDefault()
    setError('')
    if(staticPreview){
      setReply(`Thanks for trying this out, ${name.trim()||'friend'}! Live feedback saves directly to our kitchen dashboard once the backend is connected.`)
      return
    }
    setBusy(true)
    try{
      const res=await api('feedback',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,rating,topic,message,order_reference:orderReference||undefined})
      })
      setReply(res.reply||'Thank you so much — your note just reached our kitchen!')
    }catch{
      setError('Hmm, we couldn’t send that just now. Check your message and try again in a second.')
    }finally{
      setBusy(false)
    }
  }

  function open(){
    setReply('')
    setError('')
    dialog.current?.showModal()
  }

  return <>
    <button type="button" className="ck-fb-trigger" onClick={open}>
      <MessageSquareHeart size={18}/> {label}
    </button>
    <dialog ref={dialog} className="ck-fb-dialog" aria-label="Share your feedback with Clutch Kitchen">
      <div className="ck-fb-head">
        <div>
          <h3>Tell our kitchen <em>how it went</em></h3>
          <small>Every note goes straight to the owner — honest praise or tough love, we read it all.</small>
        </div>
        <button type="button" aria-label="Close feedback form" onClick={()=>dialog.current.close()}><X size={18}/></button>
      </div>
      {reply?<div className="ck-fb-thanks" role="status">
        <MessageSquareHeart size={36}/>
        <p>{reply}</p>
        <div className="ck-fb-actions">
          {waHref&&<a className="cta" href={waHref} target="_blank" rel="noreferrer">Also say hi on WhatsApp ↗</a>}
          <button type="button" onClick={()=>dialog.current.close()}>Back to Clutch Kitchen</button>
        </div>
      </div>:<form onSubmit={submit} className="ck-fb-form">
        <fieldset>
          <legend>How was your experience?</legend>
          <div className="ck-stars" role="radiogroup" aria-label="Star rating">
            {[1,2,3,4,5].map(n=><button type="button" key={n} aria-pressed={rating===n} aria-label={`${n} out of 5 stars`} onClick={()=>setRating(n)}>
              <Star size={24} fill={n<=rating?'#f9bc09':'none'} color={n<=rating?'#d69e00':'#8ea19d'}/>
            </button>)}
          </div>
          <small className="ck-mood">{mood[rating]}</small>
        </fieldset>
        <label>What is this about?
          <select value={topic} onChange={e=>setTopic(e.target.value)}>
            {topics.map(([value,title])=><option key={value} value={value}>{title}</option>)}
          </select>
        </label>
        <label>Your name
          <input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="What should we call you?"/>
        </label>
        <label>Your note
          <textarea required minLength={2} maxLength={1000} rows={3} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Loved the extra spice? Something we should sharpen next time?"/>
        </label>
        {orderReference&&<small>Linked to order <b>{orderReference}</b></small>}
        {error&&<p className="ck-fb-error" role="alert">{error}</p>}
        <button type="submit" className="cta" disabled={busy}>{busy?'Sending…':'Send to the kitchen'}</button>
      </form>}
    </dialog>
  </>
}
