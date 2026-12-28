import {StoryManager} from './Stories'
import {Clapperboard} from 'lucide-react'
import {OfferManager} from './Offers'
import {KitchenControls} from './Kitchen'
import ThemeSwitch from './ThemeSwitch'
import OrderBell from './OrderBell'
import WhatsAppDraft from './WhatsAppDraft'
import ImagePicker,{imageSrc} from './ImagePicker'
import {PreviewInbox,usePreviews} from './PreviewOrders'
import {AccountForm,accountRequest,signOut,useAccount} from './Account'
import {notifyStore} from './store'
import {useState,useRef,useEffect} from 'react'
import {TicketPercent,ChefHat, Bike, LayoutDashboard, ShoppingBag, Landmark, Utensils, CalendarDays, ChartColumn, ArrowUpRight, X, Plus, ChevronRight, Wallet, Clock, Store, Package, Settings, MessageSquareHeart} from 'lucide-react'
import {items,money} from './MenuPage'
import './admin.css'

const tabs=['Overview','Orders','Payments','Menu','Catering','Analytics','Packages','Business info','Reviews','Offers','Stories']
const icons=[LayoutDashboard,ShoppingBag,Landmark,Utensils,CalendarDays,ChartColumn,Package,Settings,MessageSquareHeart,TicketPercent,Clapperboard]
const resolution=o=>({rejected:'New receipt needed',refund_pending:'Refund pending',refunded:'Refunded',cancelled:'Cancelled'})[o.payment_status]
const stage=o=>resolution(o)||['Verify payment','Confirmed','Preparing',o.pickup?'Ready for pickup':'Out for delivery','Completed','Cancelled'][o.step]
const date=offset=>{
  const d=new Date()
  d.setDate(d.getDate()+offset)
  return d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})
}
const sum=list=>list.reduce((n,o)=>n+Number(o.amount),0)
const paid=o=>o.payment_status==='paid'
const officialPhotos=[
  ['/risky-burger.jpg','Risky Burger (toast & egg)'],
  ['/22.jpg','Risky Burger / Toast (alt)'],
  ['/5.jpg','Shawarma (two wraps)'],
  ['/10.jpg','Shawarma (loaded wrap)'],
  ['/3.jpg','Shawarma (extra filling)'],
  ['/noodles.jpg','Noodles (Nigerian & egg)'],
  ['/indomie.jpg','Indomie (fried egg)'],
  ['/zobo.jpg','Zobo (chilled hibiscus)'],
  ['/stir-fry.jpg','Stir-fried spaghetti'],
  ['/33.jpg','Puff-puff']
]

function PasswordSettings({request}){
  const dialog=useRef(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function change(e){
    e.preventDefault()
    const values=Object.fromEntries(new FormData(e.currentTarget))
    if(values.password!==values.confirm)return setError('The new passwords do not match.')
    if(values.password===values.current)return setError('Choose a different password.')
    if(!values.password.trim()||Array.from(values.password).length<15||new TextEncoder().encode(values.password).length>72)
      return setError('Use at least 15 characters and no more than 72 bytes.')
    setBusy(true)
    try{
      await request('password',values)
      location.replace('/admin?changed=1')
    }catch(e){
      if(e.message==='401')return location.replace('/admin')
      setError(e.message==='403'?'The current password is incorrect.':e.message==='429'?'Too many attempts. Try again in 15 minutes.':'Unable to change password. Please try again.')
      setBusy(false)
    }
  }
  return <>
    <button className="password-action" onClick={()=>dialog.current.showModal()}>Change password</button>
    <dialog ref={dialog} aria-label="Change password" onCancel={e=>{if(busy)e.preventDefault()}}
      onClose={()=>{dialog.current.querySelector('form').reset();setError('')}}>
      <h2>Change password</h2>
      <form onSubmit={change}>
        <label>Current password<input required type="password" name="current" autoComplete="current-password"/></label>
        <label>New password<input required type="password" name="password" autoComplete="new-password"/></label>
        <small>Use at least 15 characters, up to 72 bytes.</small>
        <label>Confirm new password<input required type="password" name="confirm" autoComplete="new-password"/></label>
        <small>Saving signs you out on all devices. Keep your new password in a password manager.</small>
        {error&&<div role="alert">{error}</div>}
        <div className="ad-line"><button type="button" disabled={busy} className="plain" onClick={()=>dialog.current.close()}>Cancel</button>
        <button disabled={busy}>{busy?'Saving…':'Save password'}</button></div>
      </form>
    </dialog>
  </>
}

export default function Admin(){
  const previews=usePreviews()
  const activePreviews=previews.filter(o=>o.stage<4).length
  const [db,setDB]=useState(null)
  const [user,setUser]=useAccount()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [stale,setStale]=useState(false)
  const request=(path,data)=>accountRequest('admin/'+path,data)
  useEffect(()=>{
    if(user?.role!=='admin'){setDB(null);setCurrent(null);return}
    let active=true
    async function refresh(){
      try{
        const fresh=await request('dashboard')
        if(active){setDB(old=>old?.kitchen?.data.revision>fresh.kitchen?.data.revision?{...fresh,kitchen:old.kitchen}:fresh);setStale(false)}
      }catch(e){
        if(!active)return
        if(e.message==='401'){setDB(null);setUser(null)}
        else setStale(true)
      }
    }
    refresh()
    const timer=setInterval(refresh,15000)
    return ()=>{active=false;clearInterval(timer)}
  },[user?.role,user?.email])
  const [notice,setNotice]=useState('')
  const [page,setPage]=useState(location.hash==='#orders'?1:0)
  const [filter,setFilter]=useState('All')
  const [search,setSearch]=useState('')
  const [current,setCurrent]=useState(null)
  const dialog=useRef(null)
  const [period,setPeriod]=useState(7)
  const [expiryNote,setExpiryNote]=useState('')
  if(user===undefined)return <main className="boot">Checking account…</main>
  if(!user)return <main className="admin-login"><ThemeSwitch/><div className="account-panel">
    <AccountForm onLogin={setUser}/><a href="/">← Return to storefront</a>
  </div></main>
  if(user.role!=='admin')return <main className="boot">Customer account · <a href="/">Return to storefront →</a></main>
  if(!db)return <main className="boot">{stale?'Dashboard unavailable. Retrying…':'Opening dashboard…'} <a href="/">Return to storefront</a></main>
  const {orders,products,catering,feedback=[]}=db
  const pendingReviews=feedback.filter(f=>!f.approved).length
  const waiting=orders.filter(o=>!paid(o)&&o.step===0&&!resolution(o))
  const proofs=waiting.filter(o=>o.payment_status==='proof_uploaded')
  const cooking=orders.filter(o=>o.step===1||o.step===2)
  const handoff=orders.filter(o=>o.step===3)
  const activeOrders=orders.filter(o=>o.step<4)
  const revenue=orders.filter(paid)
  const sales=revenue.filter(o=>o.day>=0&&o.day<period)
  const days=Array.from({length:period},(_,i)=>period-i-1)
  const daily=days.map(day=>sum(sales.filter(o=>o.day===day)))
  const counts=Object.create(null)
  sales.forEach(o=>o.lines.forEach(l=>counts[l.name]=(counts[l.name]||0)+l.quantity))
  const ranked=Object.entries(counts).sort((a,b)=>b[1]-a[1])
  function go(i,scope='All'){setPage(i);setSearch('');setFilter(scope);window.scrollTo(0,0)}
  function open(type,row){setCurrent({type,row});dialog.current.showModal()}
  async function save(type,row){
    if(busy)return
    setBusy(true)
    try{
      if(type==='products'&&row.upload){
        const {url}=await accountRequest('admin/upload',{image:row.upload})
        row={...row,image:url,upload:undefined}
      }
      await request(type,row)
      if(['products','packages','profile','delivery-fees'].includes(type))notifyStore()
      setDB(await request('dashboard'))
      if(type==='profile'||type==='delivery-fees')setNotice('Saved to the storefront.')
      else dialog.current.close()
      setError('')
    }catch(e){
      if(e.message==='401')location.reload()
      setError(type==='orders/confirm-payment'&&e.message==='409'?'This order or receipt changed. Close and reopen it to verify the latest payment.':type==='products'&&row.upload?'Photo upload failed. Try a smaller JPG, PNG or WebP image.':type==='packages'&&e.message==='409'?'That package name is already in use.':'Could not save. Reopen this record and check the values.')
    }finally{setBusy(false)}
  }
  async function runExpiry(){
    if(busy)return
    setBusy(true)
    setExpiryNote('')
    try{
      const res=await request('orders/expire',{})
      setExpiryNote(res.expiredCount?`${res.expiredCount} overdue unpaid order${res.expiredCount===1?'':'s'} marked expired.`:'No overdue unpaid orders.')
      setDB(await request('dashboard'))
    }catch{
      setExpiryNote('Could not run expiry check right now.')
    }finally{setBusy(false)}
  }
  const row=current?.row
  const group=page===8?'feedback':page===6?'packages':page===3?'products':page===4?'catering':'orders'
  const list=page===0?orders.slice(0,5):(db[group]||[])
  const matches=o=>[o.id,o.phone,o.name,o.buyer,o.dish,o.category,o.payment_status,o.provider,o.topic,o.message,o.order_reference].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  const label=o=>group==='feedback'?o.approved?'Approved':'Pending':(['products','packages'].includes(group)?o.available?'Available':'Hidden':group==='catering'?o.status:resolution(o)||(o.payment_status==='expired'?'Expired':page===2?paid(o)?'Verified':o.step===5?'Cancelled':o.payment_status==='proof_uploaded'?'Review transfers':'Pending':stage(o)))
  const visible=list.filter(o=>matches(o)&&(filter==='All'||(filter==='Pending'&&page===2?waiting.includes(o):filter==='Active'&&page===1?o.step<4:filter==='In kitchen'?cooking.includes(o):filter==='Handoff'?handoff.includes(o):filter==='Review transfers'?proofs.includes(o):label(o)===filter)))
  return <div className="admin">
    <aside className="rail">
      <a href="/"><img src="/clutch-kitchen.png" alt="Clutch Kitchen"/></a>
      <div className="tabs" aria-label="Dashboard sections">{tabs.map((name,i)=>{
        const Icon=icons[i]
        return <button key={name} aria-pressed={page===i} onClick={()=>go(i)}><Icon size={19}/>{name}{i===1&&activeOrders.length>0&&<b>{activeOrders.length}</b>}{i===2&&!!waiting.length&&<b>{waiting.length}</b>}{i===8&&!!pendingReviews&&<b>{pendingReviews}</b>}</button>
      })}</div>
      <select className="mobile-sections" aria-label="Go to section" value={page} onChange={e=>go(Number(e.target.value))}>{tabs.map((name,i)=><option key={name} value={i}>{name}</option>)}</select>
      <a href="/" className="store"><Store size={17}/> View storefront <ArrowUpRight size={16}/></a>
    </aside>
    <main className="owner-content">
      <div className="ad-top"><div><small>OWNER DASHBOARD</small><h1>{tabs[page]}</h1></div><div className="owner-controls"><ThemeSwitch/><PasswordSettings request={request}/><button onClick={()=>signOut().catch(()=>setError('Could not sign out. Please retry.'))}>Sign out</button></div></div>
      {error&&error.startsWith('Could not sign out')&&<div role="alert">{error}</div>}
      <div className={'ad-mode'+(stale?' offline':'')} role="status"><span>{stale?'Connection interrupted':'Auto-refresh · 15 sec'}</span>{stale?'Showing the last update while we reconnect.':page===3||page===7||page===6?'Saved changes appear on the storefront.':new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'Africa/Lagos'})}</div>
      <OrderBell key={user.email} orders={orders} view={()=>go(1)}/>
      {(page===0||page===7)&&db.kitchen&&<KitchenControls key={page} kitchen={db.kitchen} request={request} stale={stale}
        expanded={page===7} onChange={kitchen=>setDB(old=>({...old,kitchen}))}/>}
      {page===0&&<section className="shift-card" aria-label="Kitchen activity">
        <div className="shift-heading"><small>KITCHEN ACTIVITY</small><h2>{proofs.length?proofs.length+(proofs.length===1?' transfer to review':' transfers to review'):cooking.length?'Orders in progress':handoff.length?'Ready for handoff':'Kitchen overview'}</h2>
          <p>{proofs.length?'Check your bank for each deposit before confirming payment.':activeOrders.length?'Follow your active orders from payment to pickup or delivery.':'New orders and transfer notices will appear here.'}</p>
        </div>
        <div className="shift-actions">
          {[[Landmark,'Review transfers',proofs.length,2],[ChefHat,'In kitchen',cooking.length,1],[Bike,'Handoff',handoff.length,1]].map(([Icon,title,n,to])=>
            <button key={title} onClick={()=>go(to,title)}><Icon size={18}/>{title}<b>{n}</b><ChevronRight size={16}/></button>)}
        </div>
      </section>}
      {activePreviews>0&&page!==1&&<button className="preview-alert" onClick={()=>go(1)}>View demo orders ({activePreviews}) <ChevronRight size={16}/></button>}
      {[0,1,2].includes(page)&&orders.some(o=>o.payment_status==='refund_pending')&&<button className="refund-link" onClick={()=>go(2,'Refund pending')}>Refunds pending · {money(sum(orders.filter(o=>o.payment_status==='refund_pending')))} <ChevronRight size={16}/></button>}
      {page===1&&previews.length>0&&<PreviewInbox orders={previews}/>}
      {(page===0||page===5)&&<>
        <div className="metrics" key={page}>
          {[[Wallet,'Verified payments',money(sum(sales)),5],[ShoppingBag,'Active orders',activeOrders.length,1],[Clock,'Awaiting verification',waiting.length,2],[CalendarDays,'New enquiries',catering.filter(o=>o.status==='New').length,4]].map(([Icon,title,value,to])=>
            <button key={title} onClick={()=>go(to,({1:'Active',2:'Pending',4:'New'})[to])}><Icon/><span>{title}{to===5&&(period===1?' today':' ('+period+' days)')}</span><strong>{value}</strong><ArrowUpRight size={16}/></button>)}
        </div>
        {page===5&&<div className="sales-breakdown">
          {[[ShoppingBag,'Paid orders',sales.length],[Wallet,'Average order',money(sales.length?Math.round(sum(sales)/sales.length):0)],[Bike,'Delivery orders',sales.filter(o=>!o.pickup).length],[Store,'Pickup orders',sales.filter(o=>o.pickup).length]].map(([Icon,title,value])=><div key={title}><Icon size={19}/><span>{title}</span><strong>{value}</strong></div>)}
        </div>}
        <div className="charts">
          <div className="box">
            <div className="ad-line"><h2>Payment trends</h2><select aria-label="Period" value={period} onChange={e=>setPeriod(+e.target.value)}><option value="7">7 days</option><option value="3">3 days</option><option value="1">Today</option></select></div>
            <div className="ad-note">{money(sum(sales))} verified · {sales.length} payments by order date</div>
            <div className="bars">{days.map((day,i)=><div key={day} title={date(-day)+' · '+money(daily[i])}>
              <small>{new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(daily[i])}</small><div style={{height:Math.round(daily[i]/Math.max(...daily,1)*114)}}/>{day?date(-day):'Today'}
            </div>)}</div>
          </div>
          <div className="box"><h2>Top dishes</h2><div className="ad-note">Units on verified orders · {period===1?'Today':period+' days'}</div>
            {!ranked.length&&<p className="ad-empty">Dishes appear here after a verified payment in this period.</p>}
            {ranked.slice(0,page===0?4:ranked.length).map(([name,n])=><div key={name} className="rank"><img src={imageSrc(products.find(i=>i.name===name)?.image)||'/5.jpg'} alt=""/>{name}<b>{n}</b></div>)}
          </div>
        </div>
      </>}
      {page===7&&<div className="box business" onChange={()=>setNotice('')}><h2>Business settings</h2>
        <p>Contact details appear on your website. Owner alerts stay private. Enter all three bank fields to enable transfers, or clear all three to disable them. Double-check the account before saving.</p>
        {db.notifications&&<div className="alert-readiness"><strong>Notifications</strong>
          <span>{db.notifications.email?'Resend configured · delivery unverified':'Email off · connect Resend on the server'}</span>
          <span>{db.notifications.ownerEmail?'Owner email saved':'Owner email missing'}</span>
          <span>{db.notifications.whatsapp?'WhatsApp drafts available · tap Send in WhatsApp':'Add a public WhatsApp number for customer enquiries'}</span>
        </div>}
        <h2>Delivery fees</h2>
        <p>Enter the fee in naira for each area. Pickup is free. Existing orders keep their original delivery fee.</p>
        <form key={JSON.stringify(db.fees)} onSubmit={e=>{
          e.preventDefault()
          const fees=Object.fromEntries([...new FormData(e.currentTarget)].map(([area,value])=>[area,Number(value)]))
          save('delivery-fees',{fees,previous:db.fees})
        }}>
          {Object.entries(db.fees||{}).map(([area,fee])=><label key={area}>{area} (₦)<input type="number" name={area} defaultValue={fee} min="0" max="100000" step="1" required/></label>)}
          <button disabled={busy}>Save delivery fees</button>
          <div role="status">{error||notice}</div>
        </form>
        <h2>Kitchen details</h2>
        <form onSubmit={e=>{e.preventDefault();setError('');save('profile',{...Object.fromEntries(new FormData(e.currentTarget)),opening_hours:db.profile.opening_hours})}}>
          {Object.entries({story:'Kitchen story',location:'Pickup location',public_email:'Public email',public_phone:'Public phone',public_whatsapp:'Public WhatsApp number',bank_name:'Bank name (transfers)',account_number:'Account number (transfers)',account_name:'Account name (transfers)',owner_email:'Owner alert email (private — feedback & orders)',owner_whatsapp:'Owner alert WhatsApp (private)'}).map(([k,title])=>
            <label key={k}>{title}{k==='story'?<textarea maxLength={600} name={k} defaultValue={db.profile[k]}/>:<input maxLength={600} name={k} defaultValue={db.profile[k]} {...(k==='public_email'||k==='owner_email'?{type:'email'}:k==='account_number'?{inputMode:'numeric',pattern:'[0-9]{10}',title:'10 digits, no spaces'}:k.includes('phone')||k.includes('whatsapp')?{type:'tel',placeholder:'+234…',title:'10 to 15 digits, no spaces'}:{})}/>}</label>)}
          <button disabled={busy}>Save business details</button>
          <div role="status">{error||notice}</div>
        </form>
        <a href="/architecture">View architecture drawing →</a>
      </div>}
      {page===10&&<StoryManager db={db} update={setDB} request={request}/>}
      {page===9&&<OfferManager db={db} request={request} update={setDB}/>}
      {page!==10&&page!==9&&page!==5&&page!==7&&<div className="box">
        <div className="ad-line"><h2>{['Recent orders','Orders','Payments','Menu catalogue','Event enquiries','','Catering packages','','Customer reviews & feedback'][page]}</h2>
          {page===0&&<button onClick={()=>go(1)}>All orders <ChevronRight size={16}/></button>}
          {(page===1||page===2)&&<button disabled={busy} onClick={runExpiry}><Clock size={16}/> Expire unpaid</button>}
          {page===6&&<button onClick={()=>open('packages',{id:null,available:true,guests:10})}><Plus size={16}/> Add package</button>}
          {page===3&&<button onClick={()=>open('products',{id:null,available:true,image:'/risky-burger.jpg'})}><Plus size={16}/> Add menu item</button>}
        </div>
        {(page===1||page===2)&&expiryNote&&<p className="ad-note" role="status">{expiryNote}</p>}
        {page!==0&&<div className="tools">
          <input type="search" aria-label="Search" placeholder={group==='orders'?'Name, phone or reference…':'Search records…'} value={search} onChange={e=>setSearch(e.target.value)}/>
          <select aria-label="Filter" value={filter} onChange={e=>setFilter(e.target.value)}>
            {[...new Set(['All',...(page===1?['Active','In kitchen','Handoff']:page===2?['Pending','Review transfers']:[]),filter,...list.map(label)])].map(v=><option key={v}>{v}</option>)}</select>
        </div>}
        {visible.map(o=><button key={o.id} className="record" onClick={()=>open(group,o)}>
          {group==='products'?<img src={imageSrc(o.image)} alt=""/>:group==='feedback'?<b>{'★'.repeat(o.rating)}</b>:<b title={String(o.id)}>{group==='orders'?<><span className="full-ref">{o.id}</span><span aria-hidden="true">#{String(o.id).slice(-8).toUpperCase()}</span></>:o.id}</b>}
          <div>{o.buyer||o.name}<small>{group==='feedback'?`${o.topic} · ${(o.message||'').slice(0,70)}${(o.message||'').length>70?'…':''}`:o.dish?date(-o.day)+' · '+(o.pickup?'Pickup':'Delivery'):group==='packages'?(o.price?'From '+money(o.price):'Price by quote'):o.category||o.description||o.name}</small></div>
          <em className={['Pending','Review transfers','Verify payment','New','Refund pending','New receipt needed'].includes(label(o))?'amber':''}>{label(o)==='Review transfers'?'Review transfer':label(o)}</em>
          <b>{group==='feedback'?o.rating+'/5':['catering','packages'].includes(group)?(o.guests_max?o.guests+'–'+o.guests_max:o.guests)+' guests':money(Number(o.price??o.amount))}</b><ChevronRight size={16}/>
        </button>)}
        {!visible.length&&<p className="ad-empty">{search||filter!=='All'?'No matches. Try another search or filter.':'No records yet.'}</p>}
      </div>}
    </main>
    <dialog ref={dialog} onClose={()=>{setCurrent(null);setError('')}} aria-label="Manage record">
      <button className="float-right" aria-label="Close" onClick={()=>dialog.current.close()}><X/></button>
      {error&&<div role="alert">{error}</div>}{current&&<Editor key={row.id} type={current.type} row={row} save={save} busy={busy}/>}
    </dialog>
  </div>
}

function Editor({type,row:o,save,busy}){
  const [upload,setUpload]=useState('')
  const [photo,setPhoto]=useState(o.image||'')

  const [checked,verify]=useState(false)
  const [status,setStatus]=useState(o.status)
  if(type==='orders')return <>
    <div className="order-label">ORDER DETAILS</div><h2>{o.buyer}</h2><div className="owner-ref">{o.id}</div>
    <p>{o.pickup?'Pickup':'Delivery'} · {o.provider==='bank_transfer'?'Bank transfer':'Paystack test'} · {stage(o)}</p>
    <div className="kitchen-ticket"><strong>{o.dish}</strong><span>{o.phone}</span>{o.address&&<span>{o.address}</span>}{o.notes&&<span>Notes · {o.notes}</span>}</div>
    <WhatsAppDraft phone={o.phone} text={'Clutch Kitchen · '+o.id+' · '+money(o.amount)+' — '+(resolution(o)|| (o.payment_status==='expired'?'Reservation expired':o.step===0?(o.payment_status==='proof_uploaded'?'We are checking your transfer. Please do not pay again.':'Awaiting payment'):stage(o)))+'.'}>Update customer on WhatsApp</WhatsAppDraft>
    <p>{o.pickup?'Free pickup':(o.delivery_area||'Delivery')+' · '+money(o.delivery_fee)+' delivery'} · Total <b>{money(o.amount)}</b></p>
    {o.payment_proof_url?.startsWith('/api/admin/proofs/')?
      <a className="proof-link" href={imageSrc(o.payment_proof_url)} target="_blank" rel="noreferrer">
        <img className="proof-photo" src={imageSrc(o.payment_proof_url)} crossOrigin="use-credentials" alt="Transfer receipt"/>Open full receipt ↗
      </a>:o.payment_proof_url?.startsWith('https://')&&<a className="proof-link" href={o.payment_proof_url} target="_blank" rel="noreferrer">Open receipt link ↗</a>}
    {resolution(o)?<div className="decision-note"><strong>{resolution(o)}</strong>
      {o.cancellation_reason&&<p>{o.cancellation_reason}</p>}
      {o.payment_status==='rejected'&&<p>{o.rejection_reason}</p>}
      {o.refund_reference&&<p>{o.refund_reason} · Bank reference {o.refund_reference}</p>}
    </div>:o.payment_status==='expired'?<p><b>Expired:</b> Unpaid reservation passed the 30-minute window and was automatically cancelled.</p>:!paid(o)&&o.step===0?(o.provider==='bank_transfer'?<>
      <p>Payment status: <b>{o.payment_status.replaceAll('_',' ')}</b>.{o.payment_expires_at&&o.payment_status==='awaiting_payment'&&<> Expires {new Date(o.payment_expires_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}.</>} Verify the transfer landed in your bank app before confirming.</p>
      <label style={{display:'flex',gap:10,alignItems:'center',marginBlock:12}}>
        <input style={{width:20,height:20,flexShrink:0}} name="received" type="checkbox" checked={checked} onChange={e=>verify(e.target.checked)}/>
        I checked the bank app and matched a credit of {money(o.amount)} to this order.
      </label>
      <button disabled={!checked||busy} onClick={()=>save('orders/confirm-payment',{id:o.id,version:o.proof_version,received:checked,amount:Number(o.amount)})}>Confirm payment</button>
    </>:<p>Awaiting Paystack verification. Fulfilment starts after payment is confirmed.</p>):paid(o)&&o.step!==5&&<>
      <p>Payment verified</p>
      {o.step>0&&o.step<4&&<button onClick={()=>save(type,{...o,step:o.step+1})}>Mark as {stage({...o,step:o.step+1})}</button>}
    </>}
    {o.provider==='bank_transfer'&&<OrderActions o={o} save={save} busy={busy}/>}
  </>
  if(type==='feedback')return <>
    <h2>{o.buyer} · {'★'.repeat(o.rating)}{'☆'.repeat(5-o.rating)} ({o.rating}/5)</h2>
    <p><b>Topic:</b> {o.topic}{o.order_reference?<> · <b>Order:</b> {o.order_reference}</>:null}</p>
    <blockquote className="review-quote">
      “{o.message}”
    </blockquote>
    <form onSubmit={e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(e.currentTarget))
      save('feedback',{id:o.id,approved:Boolean(data.approved),reply:data.reply||''})
    }}>
      <label>Reply from the kitchen (optional — shown publicly if approved)
        <textarea name="reply" maxLength={600} defaultValue={o.reply||''} placeholder="Thank you so much! Glad you enjoyed it — can’t wait to serve you again."/>
      </label>
      <label className="check"><input type="checkbox" name="approved" defaultChecked={o.approved}/> Publish this review on the homepage</label>
      <button>Save review</button>
    </form>
  </>
  if(type==='packages')return <>
    <h2>{o.id?'Edit package':'Add package'}</h2>
    <form onSubmit={e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(e.currentTarget))
      save(type,{id:o.id,...data,guests:Number(data.guests),guests_max:data.guests_max?Number(data.guests_max):null,price:data.price?Number(data.price):null,available:!!data.available})
    }}>
      <label>Package name<input required name="name" defaultValue={o.name}/></label>
      <label>Menu description<textarea required name="description" defaultValue={o.description}/></label>
      <label>Minimum guests<input type="number" min="1" max="2147483647" required name="guests" defaultValue={o.guests} onChange={e=>e.target.form.elements.guests_max.min=e.target.value||1}/></label>
      <label>Maximum guests (optional)<input type="number" min={o.guests||1} max="2147483647" name="guests_max" placeholder="No upper limit" defaultValue={o.guests_max??''}/></label>
      <label>Starting package price (₦)<input type="number" min="1" max="2147483647" name="price" placeholder="Leave blank for quote only" defaultValue={o.price??''}/></label>
      <small>Shown as a starting price for the whole package. Confirm the final amount in the event quote.</small>
      <label className="check"><input name="available" type="checkbox" defaultChecked={o.available}/> Show on catering page</label>
      <button>Save package</button>
    </form>
  </>
  const product=type==='products'
  function submit(e){
    e.preventDefault()
    const data=Object.fromEntries(new FormData(e.currentTarget))
    if(product){data.upload=upload||undefined;data.image=photo;data.price=Number(data.price);data.available=!!data.available}
    save(type,{...o,...data})
  }
  return <>
    <h2>{product?o.name?'Edit menu item':'Add menu item':o.id}</h2>
    <form onSubmit={submit}>
      {product?<><label>Menu item<input name="name" required pattern=".*\S.*" defaultValue={o.name}/></label>
        <label>Category<select name="category" defaultValue={o.category||'Risky Burger'}>
          {[...new Set(['Risky Burger','Shawarma','Noodles','Zobo',o.category].filter(Boolean))].map(category=><option key={category}>{category}</option>)}
        </select></label>
        <label>Price (₦)<input name="price" type="number" min="1" required defaultValue={o.price}/></label>
        <label>Description<textarea name="desc" defaultValue={o.desc}/></label>
        <ImagePicker label="Upload food photo" image={upload} setImage={setUpload} existing={photo} disabled={busy}/>
        <label>Menu photo<select name="image" disabled={!!upload||busy} value={photo} onChange={e=>setPhoto(e.target.value)}>
          {!officialPhotos.some(([image])=>image===o.image)&&<option value={o.image}>Current upload</option>}
          {officialPhotos.map(([image,name])=><option key={image} value={image}>{name}</option>)}
        </select></label>
        <label className="check"><input type="checkbox" name="available" defaultChecked={o.available}/> Available</label>
      </>:<>
        <div>{o.buyer} · {o.name}</div><div>{o.date} · {o.venue} · {o.guests} guests · {o.phone}</div><div>{o.request}</div>
        <label>Quote (₦)<input name="quote" type="number" min="1" required={!['New','Declined'].includes(status)} defaultValue={o.quote||''}/></label>
        <label>Request status<select name="status" value={status} onChange={e=>setStatus(e.target.value)}>
          {['New','Quoted','Accepted','Deposit paid','Completed','Declined'].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Kitchen notes<textarea name="notes" defaultValue={o.notes||''}/></label>
        <small>Save changes before sharing. WhatsApp opens a draft using the last saved details.</small>
        <WhatsAppDraft phone={o.phone} text={'Clutch Kitchen · EV-'+o.id+' · '+o.date+' · '+o.guests+' guests. '+o.status+(o.quote&&o.status!=='Declined'?' · Quote '+money(o.quote):'')+'.'}>Share saved update on WhatsApp</WhatsAppDraft>
      </>}
      <button disabled={busy||upload===null}>{busy?(upload?'Uploading and saving…':'Saving…'):'Save changes'}</button>
    </form>
  </>
}

function OrderActions({o,save,busy}){
  const [action,setAction]=useState('')
  const refund=action==='refund'
  const actions=[]
  if(o.payment_status==='proof_uploaded')actions.push(['reject','Reject payment proof'])
  if(o.step<4)actions.push(['cancel','Cancel order'])
  if(o.payment_status==='refund_pending'||(o.step===4&&paid(o)))actions.push(['refund','Record full refund'])
  if(!actions.length)return null
  return <div className="order-actions">
    {!action?actions.map(([value,label])=><button type="button" key={value} disabled={busy} onClick={()=>setAction(value)}>{label}</button>):
      <form onSubmit={e=>{
        e.preventDefault()
        const fields=new FormData(e.currentTarget)
        save('orders/resolve',{id:o.id,action,expectedStatus:o.status,expectedPayment:o.payment_status,version:o.proof_version,
          reason:fields.get('reason'),reference:fields.get('reference'),returned:fields.has('returned')})
      }}>
        <strong>{actions.find(([value])=>value===action)?.[1]}</strong>
        <p>{refund?'Record only after sending the money through your bank. This does not transfer funds.':
          action==='reject'?'The customer can upload a replacement screenshot without paying again.':
          paid(o)?'Cancelling marks the full amount as refund pending.':'Check your bank first. If payment arrived, confirm it before cancelling.'}</p>
        <label>Reason shown to customer<textarea name="reason" required maxLength={300} placeholder="Explain the decision without sharing private details"/></label>
        {refund&&<>
          <label>Private bank reference<input name="reference" required maxLength={100}/></label>
          <label className="check"><input type="checkbox" name="returned" required/> I have returned {money(o.amount)} to the customer.</label>
        </>}
        <button disabled={busy}>{busy?'Saving…':refund?'Confirm refund record':action==='reject'?'Request new receipt':'Confirm cancellation'}</button>
        <button type="button" disabled={busy} onClick={()=>setAction('')}>Go back</button>
      </form>}
  </div>
}
