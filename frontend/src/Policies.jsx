import {useEffect} from 'react'
import {Bike,ShieldCheck,ScrollText,Clock,Wallet,ArrowUpRight} from 'lucide-react'
import {config} from './store'
import './policies.css'

const topics=[
  ['delivery','Delivery & pickup',Bike],
  ['cancellation','Cancellations',Clock],
  ['refunds','Refunds',Wallet],
  ['terms','Terms & conditions',ScrollText],
  ['privacy','Privacy policy',ShieldCheck]
]
export function PolicyLinks(){
  return <div className="policy-footer"><b>CUSTOMER POLICIES</b>{topics.map(([id,title])=>
    <a key={id} href={'/policies#'+id}>{title}</a>)}</div>
}
export function PolicyNotice({order=false}){
  return <div className="policy-notice">Please read our <a href="/policies#terms" target="_blank" rel="noopener">terms</a> and <a href="/policies#privacy" target="_blank" rel="noopener">privacy policy</a>.
    {order&&<> Check <a href="/policies#delivery" target="_blank" rel="noopener">delivery</a>, <a href="/policies#cancellation" target="_blank" rel="noopener">cancellations</a> and <a href="/policies#refunds" target="_blank" rel="noopener">refunds</a> before you confirm.</>}
  </div>
}

export default function Policies(){
  const {profile,fees,online}=config
  const phone=profile.public_phone||'07037654841'
  const email=profile.public_email||'clutchventures23@gmail.com'
  const locationName=profile.location||'MFM Complex, behind Mobil Filling Station, Agbowo, UI, Ibadan'
  useEffect(()=>{
    document.title='Customer policies | Clutch Kitchen'
    const jump=()=>document.getElementById(location.hash.slice(1))?.scrollIntoView()
    jump()
    window.addEventListener('hashchange',jump)
    return ()=>window.removeEventListener('hashchange',jump)
  },[])
  const copy={
    delivery:<>
      <p>Choose your area at checkout and give us the building, street, a nearby landmark and a reachable phone number. If your area is missing, contact us before ordering. Please don’t select a different area to continue.</p>
      {online&&Object.keys(fees).length>0?<dl>{Object.entries(fees).map(([name,fee])=><div key={name}><dt>{name}</dt><dd>₦{fee.toLocaleString('en-NG')}</dd></div>)}</dl>:<p>Live fees are unavailable. Check the total at checkout or call us for the current fee.</p>}
      <h3>Free pickup</h3><p>{locationName}. Wait for “Ready for pickup” before travelling and show your order reference when you arrive.</p>
      <h3>When to expect your food</h3><p>Preparation starts after payment confirmation. Any preparation estimate excludes travel time. Traffic and kitchen demand can affect arrival. <a href="/track">Track your order</a> or call us if it’s delayed, the address changes or you miss the rider.</p>
    </>,
    cancellation:<>
      <p><strong>Call the kitchen straight away.</strong> Give us your reference and tell us what you want to change or cancel. Closing the website won’t cancel an order. Check tracking for confirmation.</p>
      <h3>Before payment</h3><p>Unpaid transfer orders expire after 30 minutes. If the timer has expired, don’t transfer money. If you already paid, contact us with your reference and receipt before ordering again.</p>
      <h3>After payment</h3><p>We’ll check whether cooking or dispatch has started and explain which changes are still possible. If a paid order is cancelled, follow its refund status on the tracking page.</p>
      <h3>Catering bookings</h3><p>Contact us with your event reference and date. We’ll review the agreed quote, notice given and any costs already incurred. Ask about cancellation and deposit terms before accepting a quote. Any applicable charge must be reasonable and lawful.</p>
    </>,
    refunds:<>
      <p>Contact us promptly if your food is missing, incorrect, damaged or unsafe, if you paid twice, or if we couldn’t fulfil your order. Include your reference, what happened and any relevant photo or payment receipt. Don’t eat food you suspect is unsafe.</p>
      <h3>What happens next?</h3><p>We’ll check the order and bank records, discuss the appropriate remedy and confirm any refund amount and expected timing with you. If we cancel a paid order we cannot fulfil, you’re due a full refund.</p>
      <h3>Understand your tracking status</h3><p><strong>Refund pending</strong> means a refund is still due. <strong>Full refund recorded</strong> means the kitchen has recorded the return of funds. Check your bank account and contact us if the credit hasn’t arrived. The website does not send money automatically.</p>
      <p>If we haven’t resolved your complaint, you can contact the <a href="https://fccpc.gov.ng/">Federal Competition and Consumer Protection Commission</a>.</p>
    </>,
    terms:<>
      <p>These terms apply to orders and enquiries with Clutch Kitchen in Ibadan. Use accurate contact details, keep your login and tracking reference private, and report unauthorised account activity to us.</p>
      <h3>Prices and payment</h3><p>Check your items, quantities, extras, discounts, delivery fee and total in naira before placing an order. Transfer the exact amount to the account on your tracking page and check the recipient name. Tap “I have paid” or send a receipt. A screenshot alone doesn’t confirm payment. If a receipt is rejected, send clearer evidence of the original transfer. Don’t pay twice.</p>
      <h3>Dietary needs and catering</h3><p>Speak with the kitchen before ordering if you have allergies. Menu photos and Clutchie’s suggestions can’t confirm ingredients or rule out cross-contact. A catering enquiry does not reserve a date. Confirm the food, guest count, price, deposit and booking arrangements directly with us.</p>
      <p>These policies do not limit your rights under Nigerian law. See the <a href="https://fccpc.gov.ng/consumers/consumer-rights-responsibilities/rights-responsibilities/">FCCPC guide to consumer rights</a>.</p>
    </>,
    privacy:<>
      <p>Clutch Kitchen at {locationName} is responsible for the personal information collected through this website. Email <a href={'mailto:'+email}>{email}</a> about your information.</p>
      <h3>What we collect and why</h3><p>We use names, contact details, addresses, order items, payment records and event details to fulfil your requests and manage bookings. Missing delivery or payment information can prevent us from completing an order. We use account details and password hashes for sign-in and saved preferences.</p>
      <p>We rely on performing our agreement or responding to your request, legal obligations for required records, and legitimate interests in protecting accounts, preventing fraud and resolving disputes. Where we rely on consent, you may withdraw it.</p>
      <h3>Who receives information?</h3><p>Kitchen staff and delivery partners receive the details needed for their work. Supabase stores records and uploads. Resend handles transactional email when enabled. Hosting and technology providers may process data outside Nigeria. Contact us for details about destinations and safeguards.</p>
      <p>Only authorised staff can review uploaded receipts through the dashboard. Crop out balances and unrelated transactions. Never share passwords, PINs or one-time codes. Approved reviews can appear publicly with the name you submit.</p>
      <h3>Clutchie and your browser</h3><p>Menu questions and up to six recent chat entries may go to Groq for AI suggestions. Keep private details out of chat. You choose what to add, and staff verify payments. You can use the menu without chat. WhatsApp and social sites have their own privacy practices.</p>
      <p>A session cookie keeps you signed in. Your browser stores your bag, recent tracking information and display preferences. Sign out and clear site data when using a shared device.</p>
      <h3>Retention and your choices</h3><p>You can remove saved addresses and favourites in your account. We use order, payment and enquiry records for fulfilment, disputes and required record keeping. Retention depends on these needs and legal requirements. Copies may remain in encrypted backups until those backups are removed.</p>
      <p>Ask us for access, correction, deletion, restriction, objection or a portable copy where applicable. We may verify your identity first. You can also complain to the <a href="https://ndpc.gov.ng/">Nigeria Data Protection Commission</a>.</p>
    </>
  }
  return <main id="top" className="policy-page">
    <div className="policy-hero"><small>CLUTCH KITCHEN · CUSTOMER GUIDE</small><h1>Before you <em>order</em></h1>
      <p>Find your delivery fee, check a payment or get help with an order.</p>
      <a href={'tel:'+phone}>Call {phone} <ArrowUpRight size={17}/></a></div>
    <div className="policy-layout"><div className="policy-index" role="navigation" aria-label="Policy topics">
      {topics.map(([id,title,Icon])=><a key={id} href={'#'+id}><Icon size={18}/>{title}</a>)}
    </div><div className="policy-copy">{topics.map(([id,title,Icon])=><article key={id} id={id}><h2><Icon aria-hidden="true"/>{title}</h2>{copy[id]}<a href="#top">Back to topics ↑</a></article>)}
      <p>Updated 27 December 2026 · <a href="/about#contact">Contact the kitchen</a></p></div></div>
  </main>
}
