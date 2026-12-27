import {TastePicker,reactions as ratings,thankYou,tasteQuestion,orderAnswer,followUp} from './Taste'
import {useEffect,useRef,useState} from 'react'
import {MessageCircle,Send,X,ArrowUpRight} from 'lucide-react'
import {money} from './MenuPage'
import {api,config,staticPreview} from './store'
import './chat.css'

const categories=['Risky Burger','Shawarma','Noodles','Zobo']
const categoryOrder=category=>categories.indexOf(category)<0?categories.length:categories.indexOf(category)
const categoryLinks={
  'Risky Burger':'/menu#risky-burger',
  Shawarma:'/menu#shawarma',
  Noodles:'/menu#noodles',
  Zobo:'/menu#zobo'
}
const quickReplies=['Leave feedback','Ready now?','What’s cooking?','How do I order?','Catering packages']

function greeting(){
  return 'Hey! Welcome to Clutch Kitchen 👋 I’m Clutchie, your virtual kitchen assistant. What are you craving today?'
}

function menuPath(category){
  return categoryLinks[category]||'/menu'
}

export default function ChatWidget({items,packages,cartCount,add}){
  const ref=new URLSearchParams(location.search).get('payment')
  const reference=/^CK-[0-9a-f-]{36}$/i.test(ref||'')?ref:null
  const [note,setNote]=useState('')
  const [failure,setFailure]=useState('')
  const [busy,setBusy]=useState(false)
  const [open,setOpen]=useState(false)
  const [draft,setDraft]=useState('')
  const [pendingRating,setPendingRating]=useState(null)
  const [messages,setMessages]=useState(()=>[{id:1,from:'bot',text:reference?'Hi there 👋 I can check this order for you. Ask me “Ready now?” or tell me how your meal tasted.':greeting(),links:[{label:'See the full menu',href:'/menu'}]}])
  const context=useRef([])
  const nextId=useRef(2)
  const end=useRef(null)
  const input=useRef(null)
  const available=items.filter(item=>item&&item.available!==false)
    .sort((a,b)=>categoryOrder(a.category)-categoryOrder(b.category)||
      Number(a.sortOrder??a.id??0)-Number(b.sortOrder??b.id??0))
  const activePackages=packages.filter(item=>item&&item[0])

  useEffect(()=>{
    if(!open)return
    end.current?.scrollIntoView({block:'end',behavior:'smooth'})
    if(window.matchMedia('(pointer:fine)').matches)input.current?.focus()
  },[messages,open])

  function append(message){
    setMessages(previous=>[...previous,{id:nextId.current++,...message}])
  }

  function askTaste(){
    return {text:thankYou+'\n\n'+tasteQuestion+' Tap the face that feels right.',showRatings:true}
  }

  async function checkOrder(){
    if(!reference)return {text:'Let’s check that for you. Open your tracking link or enter your order reference on the tracking page. Then ask me here again.',links:[{label:'Track my order',href:'/track'}]}
    try{
      const order=await api('orders/'+reference,{cache:'no-store'})
      if(order.status==='completed')return askTaste()
      return {text:orderAnswer(order,config.profile.location),links:[{label:'Contact the kitchen',href:'/about#contact'}]}
    }catch{
      return {text:'I couldn’t reach the kitchen just now. Please check your tracking page again in a moment.',links:[{label:'Contact the kitchen',href:'/about#contact'}]}
    }
  }

  async function sendTaste(){
    if(!pendingRating||busy)return
    const [,emoji,label]=ratings[pendingRating-1]
    const message=note.trim()||emoji+' '+label
    setBusy(true)
    try{
      if(staticPreview){append({from:'bot',text:'This is a preview. Your feedback hasn’t been sent.'})}
      else{
        const result=await api('feedback',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({name:'Guest',rating:pendingRating,topic:'food',message,order_reference:reference||undefined})})
        append({from:'customer',text:emoji+' '+label+(note.trim()?' · '+note.trim():'')})
        append({from:'bot',text:result.reply,links:[{label:'Contact the kitchen',href:'/about#contact'}]})
      }
      setPendingRating(null)
      setNote('')
      setFailure('')
    }catch{setFailure('Your rating didn’t go through. Please try again.')}
    finally{setBusy(false)}
  }

  function reply(text){
    const query=text.trim().toLowerCase()
    const category=categories.find(name=>{
      if(name==='Risky Burger')return /\b(burger|risky|toast|bread)\b/.test(query)
      if(name==='Noodles')return /\b(noodle|noodles|indomie)\b/.test(query)
      if(name==='Zobo')return /\b(zobo|drink|drinks|hibiscus)\b/.test(query)
      return /\bshawarma\b/.test(query)
    })

    if(/\b(too spicy|too salty|cold food|not happy|bad taste|complaint|didn.t like)\b/.test(query)){
      return {text:'I’m sorry that happened. How was the taste overall? You can add a note for the kitchen with your rating, or contact the team about this order.',showRatings:true,links:[{label:'Contact the kitchen',href:'/about#contact'}]}
    }
    if(/\b(feedback|rate|rating|how did we do|review|complaint|suggestion|picked up|finished|enjoyed|taste|tasted|too spicy|too salty)\b/.test(query))return askTaste()

    if(/\b(thanks|thank you|thank u|thank you so much)\b/.test(query))return {text:'You’re welcome! ❤️ Enjoy every bite.'}
    if(/\b(deal|deals|offer|offers|discount|combo|combos|promo)\b/.test(query)){
      return {text:config.offers?.length?'The best eligible saving comes off your bag automatically. Got a private code? Enter it at checkout.':'Have a discount code? Enter it at checkout and tap Apply to see your savings.',links:[{label:'See the menu',href:'/menu'}]}
    }
    const budget=query.match(/(?:under|below|budget(?: of)?|up to|with|for|₦)\s*₦?([0-9,]+(?:\.\d+)?)\s*(k)?\b/)
    if(budget&&!/\b(guests|people|event|catering)\b/.test(query)){
      const ceiling=Number(budget[1].replaceAll(',',''))*(budget[2]?1000:1)
      const products=available.filter(i=>(!category||i.category===category)&&i.price<=ceiling&&i.name!=='Single Egg').sort((a,b)=>b.price-a.price).slice(0,3)
      if(ceiling>=100)return {text:products.length?'Here’s what fits '+money(ceiling)+' before extras and delivery. Which one sounds good?':'I couldn’t find a match at that price. Want to try a different dish?',products,links:[{label:'Full menu',href:'/menu'}]}
    }
    if(/\b(package|packages|catering|event|party|office lunch|gathering|crowd)\b/.test(query)){
      if(!activePackages.length)return {text:'Love that you’re planning something! Share your guest count, date and venue on the catering page, and our owner will put together a personal quote for you.',links:[{label:'Request a catering quote',href:'/catering#quote'}]}
      return {
        text:'Feeding a crowd? Here are our starting packages — tell us your date and guest count and we’ll tailor the menu and send a proper quote.',
        packages:activePackages,
        links:[{label:'Plan my event',href:'/catering#quote'}]
      }
    }

    if(/\b(payment|pay|paid|receipt|transfer|checkout|queue|paystack)\b/.test(query)){
      if(staticPreview)return {text:'You’re looking at our design preview right now, so payments aren’t live here. Once connected, you’ll be able to pay by bank transfer or Paystack right from checkout.',links:[{label:'Browse the menu',href:'/menu'}]}
      if(!config.bankReady&&!config.test)return {text:'Heads up — online payment isn’t switched on yet, so please don’t transfer anything through this chat. Reach out to the kitchen directly and we’ll sort you out.',links:[{label:'Contact the kitchen',href:'/about#contact'}]}
      return {text:config.bankReady?'Choose bank transfer at checkout. Once you place the order, you’ll see the account details and exact amount. Pay within 30 minutes, then tap “I have paid”.':'Only test checkout is available right now. No real payment is needed.',links:[{label:cartCount?'Go to checkout':'Open the menu',href:cartCount?'/checkout':'/menu'}]}
    }

    if(/\b(pickup|pick up|collection|ready time|what time|hours|open|closed|paused)\b/.test(query)){
      if(config.online&&config.kitchen){
        const {label,detail,hours,minutes,accepting}=config.kitchen
        return {text:[label,detail,accepting&&minutes&&('About '+minutes+' minutes of prep after payment confirmation'),hours&&('Ibadan time: '+hours)].filter(Boolean).join('. '),links:[{label:'Browse menu',href:'/menu'}]}
      }
      const hours=config.profile.opening_hours?` Our listed hours are: ${config.profile.opening_hours}.`:''
      return {text:`Pickup is free. Check your tracking page for the kitchen’s ready-for-pickup update.${hours}`,links:[{label:cartCount?'Finish my order':'Start an order',href:cartCount?'/checkout':'/menu'}]}
    }

    if(!category&&/\b(order|start|bag|place an order)\b/.test(query)){
      if(config.kitchen?.accepting===false)return {text:config.kitchen.label+'. '+config.kitchen.detail+'. You can still build a bag for later.',links:[{label:'Browse menu',href:'/menu'}]}
      return {text:cartCount
        ?`You already have ${cartCount} ${cartCount===1?'item':'items'} waiting in your bag! Head to checkout whenever you’re ready.`
        :'Let’s build your meal! Pick a dish, customize free spice/cream or paid add-ons, then check out.',
        links:[{label:cartCount?'Go to checkout':'Browse the menu',href:cartCount?'/checkout':'/menu'}]}
    }

    if(category){
      const products=available.filter(item=>item.category===category)
      return products.length
        ?{text:`Great taste! Here’s what we have under ${category} right now. Tap Add for a quick pick, or open the category to tweak eggs, proteins, cream & spice.`,products,links:[{label:`Customize ${category}`,href:menuPath(category)},{label:'Full menu',href:'/menu'}]}
        :{text:`Looks like ${category} is taking a quick break from the menu right now — check back shortly!`,links:[{label:'See what else is cooking',href:'/menu'}]}
    }

    if(/\b(menu|available|options|choices|food|craving|hungry|price|prices|cooking)\b/.test(query)){
      if(!available.length&&!staticPreview)return {text:'I’m having a quick hiccup reaching the live menu. Give it a second or tap below to reach the kitchen.',links:[{label:'Contact the kitchen',href:'/about#contact'}]}
      const counts=categories.map(name=>`${name} (${available.filter(item=>item.category===name).length})`).filter(value=>!value.endsWith('(0)'))
      return {text:`Fresh off the grill today: ${counts.join(' · ')}. Pick a category below to see exact prices, or jump straight into the full menu.`,links:[...categories.filter(name=>available.some(item=>item.category===name)).map(name=>({label:name,href:menuPath(name)})),{label:'Full menu',href:'/menu'}]}
    }

    if(/\b(hi|hello|hey|good morning|good afternoon|good evening|yo|howfar|how far)\b/.test(query)){
      return {text:'Hey there! How’s your day going? Hungry for Risky Burger, Shawarma, spicy Noodles, chilled Zobo — or planning an event?',links:[{label:'Browse menu',href:'/menu'},{label:'Catering packages',href:'/catering'}]}
    }

    return {text:'I’m not quite sure what you mean. Are you choosing a meal, checking an order, or looking to speak to the kitchen?',links:[{label:'Browse menu',href:'/menu'},{label:'Catering',href:'/catering#quote'},{label:'Write a review',href:'/#reviews'}]}
  }

  async function send(text=draft){
    const value=text.trim()
    if(!value||busy)return
    const reaction=ratings.find(([,emoji])=>emoji===value)
    if(reaction){setPendingRating(reaction[0]);setDraft('');return}
    append({from:'customer',text:value})
    setDraft('')

    if(/\b(ready|my order|where is|how long|on my way|coming now|track|delivered|in progress|i.ve paid|i have paid)\b/i.test(value)&&! /\b(place|start|how do i|feedback|review|taste)\b/i.test(value)){
      setBusy(true)
      const result=await checkOrder()
      setBusy(false)
      append({from:'bot',...result})
      return
    }
    // Keep order, feedback and payment workflows in the kitchen app.
    const local=()=>append({from:'bot',...reply(value)})
    if(staticPreview||!config.online||quickReplies.includes(value)||/\b(rating|review|feedback|complaint|too spicy|too salty|bad taste|paid|transfer|receipt|payment|paystack|checkout|discount|promo|hours|open|closed|picked up|finished|tasted|taste|enjoyed)\b/i.test(value)){
      local()
      return
    }
    setBusy(true)
    try{
      const answer=await api('clutchie',{method:'POST',headers:{'Content-Type':'application/json','X-Clutch':'storefront'},
        body:JSON.stringify({message:value,history:context.current})})
      if(answer.source==='menu'){append({from:'bot',text:answer.text,links:[{label:'Browse menu',href:'/menu'}]});return}
      if(answer.source!=='groq'){local();return}
      if(answer.action==='track'){append({from:'bot',...await checkOrder()});return}
      if(answer.action==='feedback'){append({from:'bot',...askTaste()});return}
      const products=answer.ids.map(id=>available.find(p=>p.id===id)).filter(Boolean)
      const routes={menu:['Browse menu','/menu'],checkout:cartCount?['Review bag & checkout','/checkout']:['Choose a meal','/menu'],
        catering:['Plan an event','/catering'],contact:['Contact the kitchen','/about#contact'],offers:['See offers','/menu#offers']}
      const route=routes[answer.action]||(products.length?routes.menu:null)
      context.current=[...context.current,{role:'user',text:value},{role:'assistant',text:answer.text+' '+products.map(p=>p.name).join(', ')}].slice(-6)
      append({from:'bot',ai:true,text:answer.text,products:products.length?products:null,links:route?[{label:route[0],href:route[1]}]:null})
    }catch{local()}
    finally{setBusy(false)}
  }

  function addProduct(item){
    const index=items.findIndex(p=>p?.id===item.id&&p.available&&p.price===item.price)
    if(index<0){
      append({from:'bot',text:'Oops, couldn’t drop that in automatically — open the menu and tap Add from there!'})
      return
    }
    if(config.kitchen?.accepting===false){append({from:'bot',text:config.kitchen.label+'. '+config.kitchen.detail});return}
    add(String(index),1)
    append({from:'bot',text:`Added ${item.name} (${money(item.price)}) straight to your bag! Want extra eggs, protein, or chilled Zobo to wash it down?`,links:[{label:'Open Zobo',href:'/menu#zobo'},{label:'Go to checkout',href:'/checkout'}]})
  }

  return <div className="ck-chat">
    {open&&<section className="ck-chat-panel" role="dialog" aria-modal="false" aria-labelledby="ck-chat-title">
      <header className="ck-chat-header">
        <div className="ck-chat-avatar"><MessageCircle size={19}/></div>
        <div><h2 id="ck-chat-title">Clutchie</h2><small>{config.online?'Virtual assistant · Orders & feedback':'Menu guide & ordering help'}</small></div>
        <button className="ck-chat-close" type="button" aria-label="Close chat" onClick={()=>setOpen(false)}><X size={20}/></button>
      </header>
      {staticPreview&&<div className="ck-chat-preview" role="status">Design preview mode — live feedback & payments turn on with the backend.</div>}
      {!staticPreview&&<div className="clutchie-notice">Menu questions may go to Groq AI. Keep personal and payment details out of chat.</div>}
      <div className="ck-chat-messages" aria-live="polite">
        {messages.map(message=><article key={message.id} className={`ck-chat-message ${message.from}`}>
          {message.ai&&<small className="clutchie-source">Clutchie · Groq AI</small>}
          <p>{message.text}</p>
          {message.products&&<div className="ck-chat-products">{message.products.map((item,index)=>
            <div className="ck-chat-product" key={`${item.id??item.name}-${index}`}>
              <img src={item.image} alt=""/>
              <span><b>{item.name}</b><small>{money(item.price)}</small></span>
              <button type="button" onClick={()=>addProduct(item)}>Add</button>
            </div>)}</div>}
          {message.packages&&<div className="ck-chat-packages">{message.packages.map(([name,,description,guests,image,,max,price],index)=>
            <a className="ck-chat-package" key={`${name}-${index}`} href="/catering#quote">
              <img src={image} alt=""/>
              <span><b>{name}</b><small>{max?guests+'–'+max:'From '+guests} guests · {price?'From '+money(price):'Quote required'}</small><span>{description}</span></span>
              <ArrowUpRight size={15}/>
            </a>)}</div>}
          {message.showRatings&&message===messages.at(-1)&&<TastePicker rating={pendingRating} onChoose={setPendingRating} disabled={busy}/>}
          {message.links&&<div className="ck-chat-links">{message.links.map(link=>
            <a key={link.label} href={link.href} {...(link.external?{target:'_blank',rel:'noreferrer'}:{})}>{link.label}<ArrowUpRight size={14}/></a>)}</div>}
        </article>)}
        {busy&&!pendingRating&&<div role="status">Clutchie is checking…</div>}<div ref={end}/>
      </div>
      {pendingRating?<form className="taste-note" onSubmit={e=>{e.preventDefault();sendTaste()}}>
        <label>{ratings[pendingRating-1][1]} {followUp(pendingRating)}
          <textarea rows={2} maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Add a note if you like"/>
        </label>
        <small>Sent as Guest. The kitchen may feature approved reviews.</small>
        {failure&&<div role="alert">{failure}</div>}
        <div><button type="button" disabled={busy} onClick={()=>{setPendingRating(null);setNote('');setFailure('')}}>Cancel</button>
        <button disabled={busy||note.trim().length===1}>{busy?'Sending…':note.trim()?'Send feedback':'Send rating'}</button></div>
      </form>:<>
      <div className="ck-chat-quick" aria-label="Quick questions">
        {quickReplies.map(value=><button type="button" key={value} onClick={()=>send(value)}>{value}</button>)}
      </div>
      <form className="ck-chat-form" onSubmit={event=>{event.preventDefault();send()}}>
        <input ref={input} value={draft} onChange={event=>setDraft(event.target.value)} aria-label="Message Clutch Kitchen" placeholder="Try “shawarma under ₦3,000”" maxLength={500}/>
        <button type="submit" disabled={busy||!draft.trim()} aria-label="Send message"><Send size={18}/></button>
      </form></>}
    </section>}
    <button className="ck-chat-launcher" type="button" aria-expanded={open} aria-label={open?'Close Clutchie chat':'Chat with Clutchie'} onClick={()=>setOpen(value=>!value)}>
      {open?<X size={21}/>:<><MessageCircle size={21}/><span>Ask Clutchie</span></>}
    </button>
  </div>
}
