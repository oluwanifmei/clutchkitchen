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
const quickReplies=['What’s cooking?','Catering packages','How do I order?','Pickup time','Leave feedback']
const ratings=[[1,'😕','Could be better'],[2,'🙂','Fair'],[3,'😊','Good'],[4,'😍','Very good'],[5,'🤩','Loved it!']]

function greeting(){
  const payment=config.bankReady&&config.test
    ?'At checkout you can pay by bank transfer or Paystack test checkout — whatever feels easiest.'
    :config.bankReady
      ?'At checkout you’ll see our bank details and a 30-minute timer. Just transfer the exact total and tap “I have paid”.'
      :config.test
        ?'At checkout you can use Paystack test mode — zero real charges while we’re testing.'
        :'Checkout will show whichever payment options are live. Feel free to reach out before sending money if you don’t see one.'
  return `Hey, welcome to Clutch Kitchen! Pull up a chair — we’re always happy to see you.\n\nOrdering here is super simple:\n• Browse the menu, tweak your spice, eggs or extras, and drop it in your bag.\n• Check your exact itemized total in the bag before heading to checkout.\n• ${payment}\n• Once payment lands, our kitchen fires it up fresh!\n\nWhat are you craving right now?`
}

function menuPath(category){
  return categoryLinks[category]||'/menu'
}

export default function ChatWidget({items,packages,cartCount,add}){
  const [open,setOpen]=useState(false)
  const [draft,setDraft]=useState('')
  const [pendingRating,setPendingRating]=useState(null)
  const [messages,setMessages]=useState(()=>[{id:1,from:'bot',text:greeting(),links:[{label:'See the full menu',href:'/menu'}]}])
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

  async function saveChatFeedback(score,label,note){
    if(staticPreview){
      return {
        text:`Appreciate you sharing that (${label})! Once the live backend is connected, notes like this go straight to the owner’s Reviews inbox.`,
        links:[{label:'Open the menu',href:'/menu'}]
      }
    }
    try{
      const res=await api('feedback',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:'Website Guest',rating:score,topic:'service',message:note})
      })
      const number=(config.profile.public_whatsapp||'').replace(/\D/g,'').replace(/^0/,'234')
      const href=number
        ?`https://wa.me/${number}?text=${encodeURIComponent(`Hi Clutch Kitchen! Just left ${score}/5 feedback: ${note}`)}`
        :null
      return {
        text:res.reply||'Got it — thank you so much! Your note just landed right in our kitchen inbox.',
        links:href?[{label:'Want to chat more on WhatsApp?',href,external:true}]:[{label:'Explore the menu',href:'/menu'}]
      }
    }catch{
      return {
        text:'Ah, my connection hiccupped for a second — you can also send your note directly using “Write a review” on the homepage.',
        links:[{label:'Go to reviews',href:'/#reviews'}]
      }
    }
  }

  function reply(text){
    const query=text.trim().toLowerCase()
    const category=categories.find(name=>{
      if(name==='Risky Burger')return /\b(burger|risky|toast|bread)\b/.test(query)
      if(name==='Noodles')return /\b(noodle|noodles|indomie)\b/.test(query)
      if(name==='Zobo')return /\b(zobo|drink|drinks|hibiscus)\b/.test(query)
      return /\bshawarma\b/.test(query)
    })

    const emojiMatch=ratings.find(([,emoji])=>emoji===text.trim())
    if(emojiMatch){
      const [score,emoji,label]=emojiMatch
      setPendingRating({score,label})
      return {
        text:`${emoji} “${label}” — got it! Mind dropping a quick line about what stood out (good or bad)? Just type it below and I’ll pass it straight to the owner.`,
      }
    }

    if(/\b(feedback|rate|rating|how did we do|review|complaint|suggest|suggestion)\b/.test(query)||/\b(received|picked up|delivered|finished|enjoyed)\b/.test(query)){
      return {text:'Yes please — we genuinely read every single word! Tap the emoji that matches your experience, and tell us anything on your mind.',showRatings:true}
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
      return {text:'When you’re ready, head to checkout — pick bank transfer (we hold your order for 30 minutes while you pay) or Paystack. Every single naira is itemized before you confirm.',links:[{label:cartCount?'Go to checkout':'Open the menu',href:cartCount?'/checkout':'/menu'}]}
    }

    if(/\b(pickup|pick up|collection|ready time|what time|hours|open|closed|paused)\b/.test(query)){
      if(config.online&&config.kitchen){
        const {label,detail,hours,minutes,accepting}=config.kitchen
        return {text:[label,detail,accepting&&minutes&&('About '+minutes+' minutes of prep after payment confirmation'),hours&&('Ibadan time: '+hours)].filter(Boolean).join('. '),links:[{label:'Browse menu',href:'/menu'}]}
      }
      const hours=config.profile.opening_hours?` Our listed hours are: ${config.profile.opening_hours}.`:''
      return {text:`Just pick “Pickup” at checkout (it’s free!). As soon as payment is confirmed, the kitchen shares your exact pickup time.${hours}`,links:[{label:cartCount?'Finish my order':'Start an order',href:cartCount?'/checkout':'/menu'}]}
    }

    if(/\b(order|start|bag|place an order)\b/.test(query)){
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

    return {text:'I’ve got your back! I can show prices & options, walk you through transfer or Paystack checkout, help plan catering, or pass your honest feedback straight to the owner. What sounds good?',links:[{label:'Browse menu',href:'/menu'},{label:'Catering',href:'/catering#quote'},{label:'Write a review',href:'/#reviews'}]}
  }

  async function send(text=draft){
    const value=text.trim()
    if(!value)return
    append({from:'customer',text:value})
    setDraft('')

    if(pendingRating&&!ratings.some(([,emoji])=>emoji===value)){
      const picked=pendingRating
      setPendingRating(null)
      const outcome=await saveChatFeedback(picked.score,picked.label,value)
      append({from:'bot',...outcome})
      return
    }
    append({from:'bot',...reply(value)})
  }

  function addProduct(item){
    const index=items.indexOf(item)
    if(index<0){
      append({from:'bot',text:'Oops, couldn’t drop that in automatically — open the menu and tap Add from there!'})
      return
    }
    add(String(index),1)
    append({from:'bot',text:`Added ${item.name} (${money(item.price)}) straight to your bag! Want extra eggs, protein, or chilled Zobo to wash it down?`,links:[{label:'Open Zobo',href:'/menu#zobo'},{label:'Go to checkout',href:'/checkout'}]})
  }

  return <div className="ck-chat">
    {open&&<section className="ck-chat-panel" role="dialog" aria-modal="false" aria-labelledby="ck-chat-title">
      <header className="ck-chat-header">
        <div className="ck-chat-avatar"><MessageCircle size={19}/></div>
        <div><h2 id="ck-chat-title">Chat with Clutch</h2><small>{config.online?'Friendly kitchen help & feedback':'Menu guide & ordering help'}</small></div>
        <button className="ck-chat-close" type="button" aria-label="Close chat" onClick={()=>setOpen(false)}><X size={20}/></button>
      </header>
      {staticPreview&&<div className="ck-chat-preview" role="status">Design preview mode — live feedback & payments turn on with the backend.</div>}
      <div className="ck-chat-messages" aria-live="polite">
        {messages.map(message=><article key={message.id} className={`ck-chat-message ${message.from}`}>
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
          {message.showRatings&&<div className="ck-chat-ratings">{ratings.map(([score,emoji,label])=>
            <button type="button" key={score} aria-label={label} title={label} onClick={()=>send(emoji)}>{emoji}</button>)}</div>}
          {message.links&&<div className="ck-chat-links">{message.links.map(link=>
            <a key={link.label} href={link.href} {...(link.external?{target:'_blank',rel:'noreferrer'}:{})}>{link.label}<ArrowUpRight size={14}/></a>)}</div>}
        </article>)}
        <div ref={end}/>
      </div>
      <div className="ck-chat-quick" aria-label="Quick questions">
        {quickReplies.map(value=><button type="button" key={value} onClick={()=>send(value)}>{value}</button>)}
      </div>
      <form className="ck-chat-form" onSubmit={event=>{event.preventDefault();send()}}>
        <input ref={input} value={draft} onChange={event=>setDraft(event.target.value)} aria-label="Message Clutch Kitchen" placeholder={pendingRating?'Tell us what stood out…':'Say hi or ask anything…'} maxLength={500}/>
        <button type="submit" disabled={!draft.trim()} aria-label="Send message"><Send size={18}/></button>
      </form>
    </section>}
    <button className="ck-chat-launcher" type="button" aria-expanded={open} aria-label={open?'Close Clutch Kitchen chat':'Chat with Clutch Kitchen'} onClick={()=>setOpen(value=>!value)}>
      {open?<X size={21}/>:<><MessageCircle size={21}/><span>Chat with us</span></>}
    </button>
  </div>
}
