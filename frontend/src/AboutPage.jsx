import {ArrowDown,ArrowUpRight,Clock,MapPin,Truck,Phone,MessageCircle,Utensils,ShoppingBag,Mail} from 'lucide-react'
import {config} from './store'
import './about.css'

export default function AboutPage(){
  const info=config.profile||{}
  const whatsapp=info.public_whatsapp?.replace(/\D/g,'').replace(/^0/,'234')
  const details=[
    [MapPin,'Pickup location',info.location],
    [Clock,'Opening hours',info.opening_hours],
    [Truck,'Delivery areas',info.service_areas]
  ].filter(([, ,value])=>value?.trim())
  const contacts=[
    [Phone,info.public_phone,'tel:'+info.public_phone],
    [MessageCircle,whatsapp&&'Chat on WhatsApp','https://wa.me/'+whatsapp],
    [Mail,info.public_email,'mailto:'+info.public_email]
  ].filter(([,label])=>label?.trim())
  return <main id="top" className="about-page">
    <div className="story-band"><section>
      <div className="story-copy">
        <div className="label">About Clutch Kitchen</div>
        <h1>OUR <span>KITCHEN.</span><br/>YOUR <span>TABLE.</span></h1>
        <p>Grilled shawarma, spicy Indomie, stir-fried spaghetti, golden toasties and small chops for the days you need a quick bite and the nights nobody wants to go home.</p>
        <div className="story-links"><a className="cta" href="#our-story">Our story <ArrowDown size={18}/></a>
          <a href="#contact">Get in touch</a></div>
      </div>
      <img className="story-image" src="/kitchen.jpg" alt="Preparing food at a kitchen counter"/>
    </section></div>
    <section id="our-story">
      <div className="story-photo"><img src="/33.jpg" alt="Golden puff-puff nestled in a colourful serving basket"/></div>
      <div>
        <div className="label">Our story</div>
        {info.story?.trim()?<><h2>Clutch <em>Kitchen</em></h2><p>{info.story.trim()}</p></>:<>
          <h2>Who gets the <em>last puff-puff?</em></h2>
          <p>There’s one left in the bowl. Everyone says they’re full. Then two hands reach for it at the same time.</p>
          <p>That little burst of laughter around the table is what we cook for at Clutch Kitchen. It’s why we love the crisp edges of a toastie, the hit of garlic sauce in a hot shawarma and the soft, sweet middle of a puff-puff.</p>
          <p>Sometimes it’s just you and a wrap on your lunch break. Sometimes it’s a birthday with half the neighbourhood on the guest list. Either way, we want the last bite to be as good as the first.</p>
          <p className="story-signoff">As for that last puff-puff? Split it.</p>
        </>}
      </div>
    </section>
    <section id="contact">
      <div className="label">Contact & enquiries</div>
      <h2>How can we <em>help?</em></h2>
      {contacts.length>0&&<div className="contact-channels">{contacts.map(([Icon,label,href])=>
        <a key={href} href={href}><Icon size={20}/>{label}</a>)}</div>}
      {details.length>0&&<dl>{details.map(([Icon,label,value])=>
        <div key={label}><dt><Icon size={18}/>{label}</dt><dd>{value}</dd></div>)}</dl>}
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
      <p>Choose your heat level, add extra garlic sauce or finish with a few warm bites of puff-puff.</p>
      <a className="cta" href="/menu">Explore the menu <ArrowUpRight size={18}/></a></div>
    </section>
  </main>
}
