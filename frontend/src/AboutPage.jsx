import {Camera,Music2,ArrowDown,ArrowUpRight,Clock,MapPin,Truck,Phone,MessageCircle,Utensils,ShoppingBag,Mail} from 'lucide-react'
import {useState} from 'react'
import {Copy,Check} from 'lucide-react'
import {config} from './store'
import './about.css'

export default function AboutPage(){
  const [copyStatus,setCopyStatus]=useState('')
  async function copyLocation(){
    try{await navigator.clipboard.writeText(info.location);setCopyStatus('Address copied')}
    catch{setCopyStatus('Select the address above to copy it.')}
  }
  const info=config.profile||{}
  const whatsapp=info.public_whatsapp?.replace(/\D/g,'').replace(/^0/,'234')
  const details=[
    [MapPin,'Pickup location',info.location],
    [Clock,'Opening hours',info.opening_hours],
    [Truck,'Delivery areas',info.service_areas]
  ].filter(([, ,value])=>value?.trim())
  const contacts=[
    [Phone,'Call the kitchen',info.public_phone,'tel:'+info.public_phone],
    [MessageCircle,'WhatsApp',whatsapp&&'Start a chat','https://wa.me/'+whatsapp],
    [Mail,'Email us',info.public_email,'mailto:'+info.public_email]
  ].filter(([, ,label])=>label?.trim())
  return <main id="top" className="about-page">
    <div className="story-band"><section>
      <div className="story-copy">
        <div className="label">About Clutch Kitchen</div>
        <h1>OUR <span>KITCHEN.</span><br/>YOUR <span>TABLE.</span></h1>
        <p>From Agbowo, Ibadan, with love. Grilled shawarma, spicy noodles and cold Zobo for lunch breaks and long catch-ups.</p>
        <div className="story-links"><a className="cta" href="#our-story">Our story <ArrowDown size={18}/></a>
          <a href="#contact">Get in touch</a></div>
      </div>
      <div className="story-frame"><img className="story-image" src="/kitchen.jpg" alt="Preparing food at a kitchen counter"/><a href="#contact"><MapPin size={18}/> Agbowo, Ibadan <ArrowDown size={16}/></a></div>
    </section></div>
    <section id="our-story">
      <div className="story-photo"><img src="/sharing.jpg" alt="A spread of food ready to share"/></div>
      <div>
        <div className="label">Our story</div>
        {info.story?.trim()?<><h2>Clutch <em>Kitchen</em></h2><p>{info.story.trim()}</p></>:<>
          <h2>Good food. <em>Good company.</em></h2>
          <p>There’s a moment when the first wrap comes off the grill, someone opens a chilled Zobo and everyone reaches across the table for a bite. That’s the part we love.</p>
          <p>At our kitchen in Agbowo, it might be a Risky Burger between lectures or a birthday spread for fifty. Tell us who’s coming, how much heat you like and what you want on the table.</p>
          <p className="story-signoff">You bring the people. We’ll bring the food.</p>
        </>}
      </div>
    </section>
    <section id="contact">
      <div className="label">Contact & enquiries</div>
      <h2>How can we <em>help?</em></h2>
      {contacts.length>0&&<div className="contact-channels">{contacts.map(([Icon,title,label,href])=>
        <a key={href} href={href}><Icon size={20}/><span><small>{title}</small>{label}</span><ArrowUpRight size={18}/></a>)}</div>}
      <div className="social-kitchen">
        <div><strong>Fresh from the kitchen</strong><span>@clutchkitchenng</span></div>
        <a href="https://www.instagram.com/clutchkitchenng/" target="_blank" rel="noopener noreferrer"><Camera size={19}/>Instagram<ArrowUpRight size={16}/></a>
        <a href="https://www.tiktok.com/@clutchkitchenng" target="_blank" rel="noopener noreferrer"><Music2 size={19}/>TikTok<ArrowUpRight size={16}/></a>
      </div>
      <div className="social-codes">
        {[['WhatsApp','https://wa.link/o35npr','/whatsapp-qr.png','Chat with the kitchen'],['Instagram','https://www.instagram.com/clutchkitchenng/','/instagram-qr.png','Follow @clutchkitchenng']].map(([name,url,src,action])=>
          <a key={name} href={url} target="_blank" rel="noopener noreferrer"><img src={src} alt={name+' QR code'} width="148" height="148"/><span><b>{name} <ArrowUpRight size={16}/></b>{action}<small>Scan or tap to open</small></span></a>)}
      </div>
      {details.length>0&&<dl>{details.map(([Icon,label,value])=>
        <div key={label}><dt><Icon size={18}/>{label}</dt><dd>{value}</dd>
        {Icon===MapPin&&<div className="address-actions">
          <a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(value+', Ibadan, Nigeria')} target="_blank" rel="noopener noreferrer">Open in Maps <ArrowUpRight size={16}/></a>
          <button onClick={copyLocation}>{copyStatus==='Address copied'?<Check size={16}/>:<Copy size={16}/>} Copy address</button>
          <small role="status">{copyStatus}</small>
        </div>}</div>)}</dl>}
      <div className="help-grid">
        <a href="/catering#quote"><Utensils/><h3>Planning an event?</h3>
          <p>Send us your date, venue and guest count. We’ll check availability and get back to you with a quote.</p>
          <b>Request a catering quote <ArrowUpRight size={19}/></b></a>
        <a href="/track"><ShoppingBag/><h3>Already ordered?</h3>
          <p>Use the reference from checkout to see whether your food is being prepared, ready for pickup or on its way.</p>
          <b>Track your order <ArrowUpRight size={19}/></b></a>
      </div>
    </section>
    <section className="about-menu">
      <img loading="lazy" src="/10.jpg" alt="Grilled chicken shawarma"/>
      <div><h2>Make it <em>yours.</em></h2>
      <p>Choose your favourite, add the extras you want and review your order in your bag.</p>
      <a className="cta" href="/menu">Explore the menu <ArrowUpRight size={18}/></a></div>
    </section>
  </main>
}
