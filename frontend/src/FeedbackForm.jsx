import {TastePicker,reactions,thankYou,tasteQuestion,followUp} from './Taste'
import {useState,useRef} from 'react'
import {X,MessageSquareHeart} from 'lucide-react'
import {api,config,staticPreview} from './store'

const topics=[
  ['food','Food & taste'],
  ['delivery','Delivery'],
  ['service','Service'],
  ['catering','Catering'],
  ['website','Website'],
  ['other','Something else']
]

export default function FeedbackButton({label='Leave feedback',orderReference='',userName='',dish=''}){
  const dialog=useRef(null)
  const [rating,setRating]=useState(0)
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
    if(!rating||busy)return
    if(staticPreview){
      setReply(`Thanks for trying this out, ${name.trim()||'friend'}! Live feedback saves directly to our kitchen dashboard once the backend is connected.`)
      return
    }
    setBusy(true)
    try{
      const res=await api('feedback',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:name.trim()||'Guest',rating,topic,message:message.trim()||reactions[rating-1].slice(1).join(' '),order_reference:orderReference||undefined})
      })
      setReply(res.reply||'Thank you so much — your note just reached our kitchen!')
    }catch{
      setError('Hmm, we couldn’t send that just now. Check your message and try again in a second.')
    }finally{
      setBusy(false)
    }
  }

  function open(){
    if(reply){setRating(0);setMessage('');setName(userName);setTopic('food')}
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
          <h3>How did we <em>do today?</em></h3>
          <small>{thankYou}</small>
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
          <legend>{topic==='food'?(dish?'How did your '+dish+' taste?':tasteQuestion):'How was your experience?'}</legend>
          <TastePicker rating={rating} onChoose={setRating} disabled={busy}/>
          <small className="ck-mood" aria-live="polite">{rating?followUp(rating,topic):'Tap the emoji that best describes it.'}</small>
        </fieldset>
        <label>What is this about?
          <select value={topic} onChange={e=>setTopic(e.target.value)}>
            {topics.map(([value,title])=><option key={value} value={value}>{title}</option>)}
          </select>
        </label>
        <label>Your name (optional)
          <input maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Guest"/>
        </label>
        <label>Your note (optional)
          <textarea minLength={2} maxLength={1000} rows={3} value={message} onChange={e=>setMessage(e.target.value)} placeholder="What would you like the kitchen to know?"/>
        </label>
        <small>{orderReference?"Linked to this order. ":""}Approved reviews may appear on our homepage. Leave out personal details.</small>
        {error&&<p className="ck-fb-error" role="alert">{error}</p>}
        <button type="submit" className="cta" disabled={!rating||busy||message.trim().length===1}>{busy?'Sending…':message.trim()?'Send feedback':'Send rating'}</button>
      </form>}
    </dialog>
  </>
}
