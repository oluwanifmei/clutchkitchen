import {useEffect,useRef,useState} from 'react'
import {MessageCircle,Send,X,ArrowUpRight} from 'lucide-react'
import {money} from './MenuPage'
import {config,staticPreview} from './store'
import './chat.css'

const categories=['Risky Burger','Shawarma','Noodles','Zobo']
const categoryOrder=category=>categories.indexOf(category)<0?categories.length:categories.indexOf(category)
const categoryLinks={
  'Risky Burger':'/menu#risky-burger',
  Shawarma:'/menu#shawarma',
  Noodles:'/menu#noodles',
  Zobo:'/menu#zobo'
}
const quickReplies=['Show me the menu','Catering packages','How do I order?','Pickup time','Give feedback']
const ratings=[['😕','Could be better'],['🙂','Fair'],['😊','Good'],['😍','Very good'],['🤩','Perfect']]

function greeting(){
  const payment=config.bankReady
    ?'At checkout, follow the bank-transfer steps and share your payment proof so the kitchen can verify it.'
    :config.test
      ?'At checkout, use the Paystack test option shown there; it does not charge real money.'
      :'Checkout will show any payment options currently available. If none are available, contact the kitchen before sending money.'
  return `Hi, welcome to Clutch Kitchen 🍴\nWhether you’re back for a favourite or trying us for the first time, we’re happy you’re here 🤗\n\nHere’s how to get your order moving:\n1. Choose your food, customize it and add it to your bag.\n2. Send your order through checkout so we can confirm the details.\n3. ${payment}\n4. After payment is verified, we’ll confirm your pickup time or delivery handoff.\n\nWhat are you craving today?`
}

function menuPath(category){
  return categoryLinks[category]||'/menu'
}

export default function ChatWidget({items,packages,cartCount,add}){
  const [open,setOpen]=useState(false)
  const [draft,setDraft]=useState('')
  const [messages,setMessages]=useState(()=>[{id:1,from:'bot',text:greeting(),links:[{label:'Browse the full menu',href:'/menu'}]}])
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
    input.current?.focus()
  },[messages,open])

  function append(message){
    setMessages(previous=>[...previous,{id:nextId.current++,...message}])
  }

  function reply(text){
    const query=text.trim().toLowerCase()
    const category=categories.find(name=>{
      if(name==='Risky Burger')return /\b(burger|risky)\b/.test(query)
      if(name==='Noodles')return /\b(noodle|noodles|indomie)\b/.test(query)
      if(name==='Zobo')return /\b(zobo|drink|drinks)\b/.test(query)
      return /\bshawarma\b/.test(query)
    })

    if(/^(😕|🙂|😊|😍|🤩)$/.test(text.trim())){
      const rating=ratings.find(([emoji])=>emoji===text.trim())
      const number=(config.profile.public_whatsapp||'').replace(/\D/g,'').replace(/^0/,'234')
      const href=number
        ?`https://wa.me/${number}?text=${encodeURIComponent(`Clutch Kitchen feedback: ${rating[0]} ${rating[1]}`)}`
        :'/about#contact'
      return {
        text:`Thank you for choosing us! ❤️ Your ${rating[1].toLowerCase()} rating means a lot. Tap below to share it with the kitchen so we can keep making every bite better.`,
        links:[{label:number?'Share feedback on WhatsApp':'Contact the kitchen',href,external:Boolean(number)}]
      }
    }

    if(/\b(feedback|rate|rating|how did we do|review)\b/.test(query)||/\b(received|picked up|delivered|finished|enjoyed)\b/.test(query)){
      return {text:'Thanks for checking in! If you’ve received your order, choose the emoji that best describes it. Your feedback helps us make every bite better. 🫶🏽',showRatings:true}
    }

    if(/\b(package|packages|catering|event|party|office lunch|gathering)\b/.test(query)){
      if(!activePackages.length)return {text:'I can help with catering. Tell us your guest count, date and venue on the catering page, and the kitchen will prepare a quote.',links:[{label:'Request a catering quote',href:'/catering#quote'}]}
      return {
        text:'Planning for a group? These packages are starting points, not fixed-price carts. Pick one and request a quote; the kitchen will confirm the menu, availability and price.',
        packages:activePackages,
        links:[{label:'Plan catering and request a quote',href:'/catering#quote'}]
      }
    }

    if(/\b(payment|pay|paid|receipt|transfer|checkout|queue)\b/.test(query)){
      if(staticPreview)return {text:'This is a design preview, so it cannot accept or verify a real payment. The live checkout shows the payment options configured for your order.',links:[{label:'Open the menu',href:'/menu'}]}
      if(!config.bankReady&&!config.test)return {text:'Online payment is not enabled right now, so please do not send money through this chat. Contact the kitchen to arrange your order; when checkout payment is available, the team verifies it before confirming your place in the queue.',links:[{label:'Contact the kitchen',href:'/about#contact'}]}
      return {text:'Place your order through checkout and use the payment option shown there. For a bank transfer, share the payment proof through the order-tracking instructions. The kitchen verifies payment before confirming your place in the queue.',links:[{label:'Continue to checkout',href:cartCount?'/checkout':'/menu'}]}
    }

    if(/\b(pickup|pick up|collection|ready time|what time)\b/.test(query)){
      return {text:'Choose Pickup at checkout. Once the order and payment are confirmed, the kitchen will share a specific pickup time. The chat can’t promise a time before the kitchen confirms it.',links:[{label:'View or start an order',href:cartCount?'/checkout':'/menu'}]}
    }

    if(/\b(order|start|bag|place an order)\b/.test(query)){
      return {text:cartCount
        ?'Your bag is ready. Head to checkout to confirm your details and send the order to the kitchen.'
        :'Let’s get your favourites into the bag. Choose a dish, customize any extras, then continue to checkout.',
        links:[{label:cartCount?'Go to checkout':'Start with the menu',href:cartCount?'/checkout':'/menu'}]}
    }

    if(category){
      const products=available.filter(item=>item.category===category)
      return products.length
        ?{text:`Good choice! Here are the ${category} choices currently on the menu. Prices shown are the base prices; Add puts one standard serving in your bag. Open the category to customize extras.`,products,links:[{label:`Open ${category}`,href:menuPath(category)},{label:'View all menu choices',href:'/menu'}]}
        :{text:`I can’t see any ${category} choices available right now. Please check the full menu again shortly.`,links:[{label:'Open the menu',href:'/menu'}]}
    }

    if(/\b(menu|available|options|choices|food|craving|hungry|price|prices)\b/.test(query)){
      if(!available.length&&!staticPreview)return {text:'I can’t reach the live menu just now. Please try again in a moment or contact the kitchen for help.',links:[{label:'Contact the kitchen',href:'/about#contact'}]}
      const counts=categories.map(name=>`${name} (${available.filter(item=>item.category===name).length})`).filter(value=>!value.endsWith('(0)'))
      return {text:`Here’s what’s available right now: ${counts.join(' · ')}. Tell me a category for its choices and prices, or open the full menu to browse everything.`,links:[...categories.filter(name=>available.some(item=>item.category===name)).map(name=>({label:name,href:menuPath(name)})),{label:'Open full menu',href:'/menu'}]}
    }

    if(/\b(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(query)){
      return {text:'Hey there! 👋 What sounds good today: a Risky Burger, Shawarma, Noodles, Zobo, or a spread for your event?',links:[{label:'Browse menu',href:'/menu'},{label:'See catering packages',href:'/catering'}]}
    }

    return {text:'I’m here to help 😊 I can show menu choices and prices, explain ordering and payment, find a catering package, or collect your feedback. What would you like to do?',links:[{label:'Browse menu',href:'/menu'},{label:'Catering',href:'/catering#quote'}]}
  }

  function send(text=draft){
    const value=text.trim()
    if(!value)return
    append({from:'customer',text:value})
    setDraft('')
    append({from:'bot',...reply(value)})
  }

  function addProduct(item){
    const index=items.indexOf(item)
    if(index<0){
      append({from:'bot',text:'I couldn’t add that item just now. Open the menu and choose it there, and I’ll keep helping.'})
      return
    }
    add(String(index),1)
    append({from:'bot',text:`${item.name} is in your bag at ${money(item.price)}. You can choose paid extras from the menu, then head to checkout when you’re ready.`,links:[{label:'Review your bag',href:'/checkout'}]})
  }

  return <div className="ck-chat">
    {open&&<section className="ck-chat-panel" role="dialog" aria-modal="false" aria-labelledby="ck-chat-title">
      <header className="ck-chat-header">
        <div className="ck-chat-avatar"><MessageCircle size={19}/></div>
        <div><h2 id="ck-chat-title">Chat with Clutch</h2><small>{config.online?'Here to help with your order':'Menu help and ordering guide'}</small></div>
        <button className="ck-chat-close" type="button" aria-label="Close chat" onClick={()=>setOpen(false)}><X size={20}/></button>
      </header>
      {staticPreview&&<div className="ck-chat-preview" role="status">Preview only: this chat does not send orders or payments.</div>}
      <div className="ck-chat-messages" aria-live="polite">
        {messages.map(message=><article key={message.id} className={`ck-chat-message ${message.from}`}>
          <p>{message.text}</p>
          {message.products&&<div className="ck-chat-products">{message.products.map((item,index)=>
            <div className="ck-chat-product" key={`${item.id??item.name}-${index}`}>
              <img src={item.image} alt=""/>
              <span><b>{item.name}</b><small>{money(item.price)}</small></span>
              <button type="button" onClick={()=>addProduct(item)}>Add</button>
            </div>)}</div>}
          {message.packages&&<div className="ck-chat-packages">{message.packages.map(([name,,description,guests,image],index)=>
            <a className="ck-chat-package" key={`${name}-${index}`} href="/catering#quote">
              <img src={image} alt=""/>
              <span><b>{name}</b><small>From {guests} guests · Quote required</small><span>{description}</span></span>
              <ArrowUpRight size={15}/>
            </a>)}</div>}
          {message.showRatings&&<div className="ck-chat-ratings">{ratings.map(([emoji,label])=>
            <button type="button" key={emoji} aria-label={label} title={label} onClick={()=>send(emoji)}>{emoji}</button>)}</div>}
          {message.links&&<div className="ck-chat-links">{message.links.map(link=>
            <a key={link.label} href={link.href} {...(link.external?{target:'_blank',rel:'noreferrer'}:{})}>{link.label}<ArrowUpRight size={14}/></a>)}</div>}
        </article>)}
        <div ref={end}/>
      </div>
      <div className="ck-chat-quick" aria-label="Quick questions">
        {quickReplies.map(value=><button type="button" key={value} onClick={()=>send(value)}>{value}</button>)}
      </div>
      <form className="ck-chat-form" onSubmit={event=>{event.preventDefault();send()}}>
        <input ref={input} value={draft} onChange={event=>setDraft(event.target.value)} aria-label="Message Clutch Kitchen" placeholder="Type a message…" maxLength={300}/>
        <button type="submit" disabled={!draft.trim()} aria-label="Send message"><Send size={18}/></button>
      </form>
    </section>}
    <button className="ck-chat-launcher" type="button" aria-expanded={open} aria-label={open?'Close Clutch Kitchen chat':'Chat with Clutch Kitchen'} onClick={()=>setOpen(value=>!value)}>
      {open?<X size={21}/>:<><MessageCircle size={21}/><span>Chat with us</span></>}
    </button>
  </div>
}
