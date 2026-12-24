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
        <p>Loaded Risky Burgers, grilled Shawarma, spicy Noodles and chilled Zobo for a quick bite or a table full of friends.</p>
        <div className="story-links"><a className="cta" href="#our-story">Our story <ArrowDown size={18}/></a>
          <a href="#contact">Get in touch</a></div>
      </div>
      <img className="story-image" src="/kitchen.jpg" alt="Preparing food at a kitchen counter"/>
    </section></div>
    <section id="our-story">
      <div className="story-photo"><img src="/sharing.jpg" alt="A spread of food ready to share"/></div>
      <div>
        <div className="label">Our story</div>
        {info.story?.trim()?<><h2>Clutch <em>Kitchen</em></h2><p>{info.story.trim()}</p></>:<>
          <h2>Good food. <em>Good company.</em></h2>
          <p>Clutch Kitchen brings together bold, familiar favourites: a loaded Risky Burger, a grilled Shawarma wrap, spicy Noodles and chilled Zobo.</p>
          <p>Whether you are grabbing a quick lunch or planning a gathering, make your order yours with clear choices, simple add-ons and a bag that keeps everything together.</p>
          <p className="story-signoff">Pick a favourite. Make it your clutch.</p>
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
      <p>Choose your favourite, add the extras you want and review your order in your bag.</p>
      <a className="cta" href="/menu">Explore the menu <ArrowUpRight size={18}/></a></div>
    </section>
  </main>
}
