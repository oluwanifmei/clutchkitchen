import {Deals} from './Offers'
import {KitchenStatus} from './Kitchen'
import {Favourite,useSaved} from './Saved'
import {useState,useRef,useEffect} from 'react'
import {Plus,Minus,X,Search,SlidersHorizontal} from 'lucide-react'
import './menu.css'

export const money = n => '₦'+Number(n||0).toLocaleString('en-NG')

const burgerOpts = {
  category:'Risky Burger',
  option:'Free request (cream / spice)',
  choices:['Regular','Extra cream','Extra spice','Cream & spice'],
  extras:{'Extra Egg':400,'Sausage':400,'Chicken Filling':1500,'Beef Suya Filling':1500}
}
const shawarmaOpts = {
  category:'Shawarma',
  option:'Free request',
  choices:['Regular','Extra cream'],
  extras:{}
}
const noodleOpts = {
  category:'Noodles',
  option:'Free request (spicy / veggies)',
  choices:['Regular','Extra spicy','Veggies & onions','Spicy + veggies & onions'],
  extras:{
    'Extra Noodle':500,'Extra Egg':400,'Sausage':400,'Shredded Chicken':1200,
    'Drumstick / Thigh':1500,'Plantain':500,'Smoked Fish':500,'Ponmo':500,
    'Turkey':3000,'Prawn':1000,'Beef':1000
  }
}

export const items=[
  // Risky Burger (real toasted bread photos)
  {...burgerOpts,name:'Risky Burger — Small Bread (¼) · 1 Egg',price:1100,image:'/22.jpg',featured:false,sortOrder:1,
    desc:'Small bread (¼) with 1 egg included. Add extra egg (₦1,500 total), sausage or protein fillings. Extra cream & spice free on request.'},
  {...burgerOpts,name:'Risky Burger — Medium Bread (⅓) · 2 Eggs',price:1600,image:'/risky-burger.jpg',featured:true,sortOrder:2,
    desc:'Medium bread (⅓) with 2 eggs included. Add extra egg (₦2,000 total), sausage or protein fillings. Extra cream & spice free on request.'},
  {...burgerOpts,name:'Risky Burger — Big Bread (½) · 2 Eggs',price:1800,image:'/risky-burger.jpg',featured:false,sortOrder:3,
    desc:'Big bread (½) with 2 eggs included. Add extra egg (₦2,200 total), sausage or protein fillings. Extra cream & spice free on request.'},

  // Shawarma (distinct real wrap photos per tier)
  {...shawarmaOpts,name:'Shawarma — No Sausage',price:2000,image:'/5.jpg',featured:false,sortOrder:1,
    desc:'Classic grilled shawarma wrap, no sausage. Extra cream is free on request.'},
  {...shawarmaOpts,name:'Shawarma — 1 Sausage',price:2500,image:'/10.jpg',featured:false,sortOrder:2,
    desc:'Grilled shawarma wrap with 1 juicy sausage. Extra cream is free on request.'},
  {...shawarmaOpts,name:'Shawarma — 2 Sausages',price:3000,image:'/5.jpg',featured:true,sortOrder:3,
    desc:'Grilled shawarma wrap loaded with 2 sausages. Extra cream is free on request.'},
  {...shawarmaOpts,name:'Shawarma — Extra Filling',price:4000,image:'/3.jpg',featured:false,sortOrder:4,
    desc:'Loaded shawarma wrap packed with extra filling. Extra cream is free on request.'},

  // Noodles (real Nigerian Indomie & egg photos)
  {...noodleOpts,name:'Noodles — 1 Pack',price:600,image:'/indomie.jpg',featured:false,sortOrder:1,
    desc:'One pack of freshly cooked noodles. Veggies, onions & extra spicy are FREE on request. Add eggs, proteins or plantain below.'},
  {...noodleOpts,name:'Noodles — 2 Packs + 1 Egg',price:1500,image:'/noodles.jpg',featured:true,sortOrder:2,
    desc:'Two packs of noodles with 1 egg included. Veggies, onions & extra spicy are FREE on request. Customize with proteins & sides.'},
  {category:'Noodles',option:'Preparation',choices:['Fried','Boiled'],extras:{},name:'Single Egg',price:500,image:'/indomie.jpg',featured:false,sortOrder:3,
    desc:'One egg prepared fried or boiled — great on its own or alongside noodles.'},

  // Zobo (real chilled hibiscus drink photo) — Medium omitted until price is confirmed
  {category:'Zobo',option:'Serving',choices:['Chilled'],extras:{},name:'Zobo — Small',price:250,image:'/zobo.jpg',featured:false,sortOrder:1,
    desc:'Chilled homemade spiced hibiscus drink (small bottle).'},
  {category:'Zobo',option:'Serving',choices:['Chilled'],extras:{},name:'Zobo — Big',price:500,image:'/zobo.jpg',featured:false,sortOrder:2,
    desc:'Chilled homemade spiced hibiscus drink (big bottle).'}
]

export function line(key){
  const [i,c=0,...extras]=String(key).split(':')
  const item=items[i]
  if(!item)return null
  const basePrice=Number(item.price)||0
  const freeChoice=item.choices?.[c]??item.choices?.[0]??''
  const extrasList=extras
    .filter(x=>x&&Object.hasOwn(item.extras||{},x))
    .map(name=>({name,price:Number(item.extras[name])||0}))
  const extrasTotal=extrasList.reduce((sum,e)=>sum+e.price,0)
  const unitPrice=basePrice+extrasTotal
  return {
    ...item,
    basePrice,
    freeChoice,
    extrasList,
    extrasTotal,
    price:unitPrice,
    details:[freeChoice,...extrasList.map(e=>e.name)].filter(Boolean).join(' · ')
  }
}

export function cartSummary(cart){
  let itemCount=0,baseSubtotal=0,extrasSubtotal=0
  for(const [key,qty] of Object.entries(cart||{})){
    const info=line(key)
    const n=Number(qty)||0
    if(!info||n<=0)continue
    itemCount+=n
    baseSubtotal+=info.basePrice*n
    extrasSubtotal+=info.extrasTotal*n
  }
  return {itemCount,baseSubtotal,extrasSubtotal,subtotal:baseSubtotal+extrasSubtotal}
}

function Customize({index,add,close}){
  const item=items[index]
  const [choice,choose]=useState(0)
  const [extras,setExtras]=useState([])
  const [quantity,setQuantity]=useState(1)
  const key=choice||extras.length?[index,choice,...extras].join(':'):String(index)
  const preview=line(key)
  const grandTotal=(preview?.price||item.price)*quantity
  return <>
    <img className="dish-photo" src={item.image} alt={item.name}/>
    <button className="dismiss" onClick={close} aria-label="Close customization"><X/></button>
    <div className="options">
      <h3 id="dish-title">{item.name}</h3>
      <small>{item.desc}</small>
      {item.choices.length>1&&<fieldset><legend>{item.option} <em className="free-tag">Free</em></legend>
        <div className="choices">{item.choices.map((label,i)=>
          <button type="button" key={label} aria-pressed={choice===i} onClick={()=>choose(i)}>{label}</button>)}</div>
      </fieldset>}
      {item.portions?.map(({label,base,options})=>{
        const value=extras.find(x=>options.includes(x))||''
        return <label className="portion" key={label}>{label}
          <select value={value} onChange={e=>setExtras([...extras.filter(x=>!options.includes(x)),e.target.value].filter(Boolean).sort())}>
            <option value="">{base} included</option>
            {options.map((x,i)=><option key={x} value={x}>{base+i+1} total (+{money(item.extras[x])})</option>)}
          </select>
        </label>
      })}
      {!item.portions&&Object.keys(item.extras).length>0&&<fieldset><legend>Add-ons &amp; extras <small>(optional)</small></legend>
        {Object.entries(item.extras).map(([name,price])=>
          <label key={name}><input type="checkbox" checked={extras.includes(name)}
            onChange={e=>setExtras(e.target.checked?[...extras,name].sort():extras.filter(x=>x!==name))}/>
            {name}<b>+{money(price)}</b></label>)}
      </fieldset>}
      <div className="custom-calc" aria-live="polite">
        <span>Base {money(preview.basePrice)}{preview.extrasTotal>0?` + Extras ${money(preview.extrasTotal)}`:''}</span>
        <b>{quantity} × {money(preview.price)} = {money(grandTotal)}</b>
      </div>
    </div>
    <div className="order-row">
      <button type="button" aria-label="Decrease quantity" disabled={quantity===1} onClick={()=>setQuantity(quantity-1)}><Minus size={18}/></button>
      <span className="qty-val" aria-live="polite">{quantity}</span>
      <button type="button" aria-label="Increase quantity" onClick={()=>setQuantity(quantity+1)}><Plus size={18}/></button>
      <button type="button" className="confirm" onClick={()=>{add(key,quantity);close()}}>Add to bag · {money(grandTotal)}</button>
    </div>
  </>
}

export default function MenuPage({add,showBag,addPair}){
  const saved=useSaved()
  function readFilter(){
    const h=location.hash.toLowerCase()
    if(h==='#favourites')return 'Favourites'
    if(h==='#noodles'||h==='#indomie')return 'Noodles'
    if(h==='#shawarma')return 'Shawarma'
    if(h==='#burger'||h==='#risky-burger')return 'Risky Burger'
    if(h==='#drinks'||h==='#zobo')return 'Zobo'
    return 'All'
  }
  const [filter,setFilter]=useState(readFilter)
  const [query,setQuery]=useState('')
  useEffect(()=>{
    function navigate(){
      setFilter(readFilter())
      setQuery('')
      if(location.hash==='#favourites')document.querySelector('#menu-items')?.scrollIntoView()
    }
    if(location.hash==='#favourites')navigate()
    if(location.hash==='#offers')document.getElementById('offers')?.scrollIntoView()
    window.addEventListener('hashchange',navigate)
    return ()=>window.removeEventListener('hashchange',navigate)
  },[])
  const search=query.trim().toLowerCase()
  const [selected,select]=useState(null)
  const modal=useRef(null)
  const availableItems=items.map((item,i)=>item&&item.available!==false?{item,i}:null).filter(Boolean)
  useEffect(()=>{
    if(selected!==null&&!items[selected]?.available)modal.current?.close()
    if(filter!=='All'&&filter!=='Favourites'&&!availableItems.some(({item})=>item.category===filter))setFilter('All')
  })
  const order=['Risky Burger','Shawarma','Noodles','Zobo']
  const categoryPosition=category=>order.includes(category)?order.indexOf(category):order.length
  const found=[...new Set(availableItems.map(({item})=>item.category))]
  const categories=[...order.filter(c=>found.includes(c)),...found.filter(c=>!order.includes(c))]
  const favourites=availableItems.filter(({item})=>saved.ids.includes(item.id))
  const visible=(filter==='Favourites'?favourites:availableItems).filter(({item})=>(filter==='All'||filter==='Favourites'||item.category===filter)&&[item.name,item.category,item.desc].join(' ').toLowerCase().includes(search))
    .sort((a,b)=>categoryPosition(a.item.category)-categoryPosition(b.item.category)||
      (a.item.sortOrder??a.item.id??a.i)-(b.item.sortOrder??b.item.id??b.i))
  const countIn=cat=>cat==='Favourites'?favourites.length:cat==='All'?availableItems.length:availableItems.filter(({item})=>item.category===cat).length
  const hashFor=name=>({Favourites:'#favourites',Noodles:'#noodles',Shawarma:'#shawarma','Risky Burger':'#risky-burger',Zobo:'#zobo'})[name]||location.pathname
  return <main id="top" className="catalog">
    <div className="menu-intro"><section>
      <div className="menu-kicker">Made in Agbowo · Ibadan</div>
      <h1>The <em>menu.</em></h1>
      <p>Choose your bite, pick your extras and see the total as you go.</p>
      <KitchenStatus/>
      <div className="dish-search"><Search size={20}/>
        <input type="search" aria-label="Search the menu" placeholder="Search shawarma, noodles, Zobo…" value={query} onChange={e=>setQuery(e.target.value)} />
        {query&&<button aria-label="Clear search" onClick={()=>setQuery('')}><X size={17}/></button>}
      </div>
    </section></div>
    <Deals addPair={addPair}/>
    <section className="selection" id="menu-items">
      <nav className="menu-categories" aria-label="Menu categories">
        {['All',...(saved.customer||filter==='Favourites'?['Favourites']:[]),...categories].map(name=>
          <button key={name} aria-pressed={name===filter} onClick={()=>{
            setFilter(name)
            history.replaceState(null,'',name==='All'?location.pathname:hashFor(name))
          }}>{name}<small>{countIn(name)}</small></button>)}
      </nav>
      <div className="menu-meta"><p className="menu-count" role="status">
        {search?visible.length+' matching '+(visible.length===1?'dish':'dishes'):filter==='All'?`${availableItems.length} menu choices`:`${visible.length} ${visible.length===1?'choice':'choices'} in ${filter}`}
      </p><a href="/catering">Planning for a group? Explore catering packages →</a></div>
      {!visible.length&&<div className="no-results"><h3>{filter==='Favourites'&&!search?'Your favourites':'No dishes found'}</h3><p>{filter!=='Favourites'||search?'Try another name or view all categories.':saved.loading?'Loading your saved dishes…':!saved.customer?'Sign in with a customer account to see your favourites.':saved.failed?'Your favourites could not load. Please refresh.':'Tap a heart to save a dish. Only available dishes appear here.'}</p><button onClick={()=>{setFilter('All');setQuery('');history.replaceState(null,'',location.pathname)}}>Show full menu</button></div>}
      <div className="dishes" key={filter}>
        {visible.map(({item,i})=>{
          const extraCount=Object.keys(item.extras||{}).length
          const hasOptions=extraCount>0||item.choices.length>1
          return <article key={i}>
            <div className="menu-photo"><Favourite item={item}/><img src={item.image} alt={item.name} loading="lazy"/></div>
            <div><small>{item.category}{extraCount>0?' · '+extraCount+' add-ons':''}</small><h3>{item.name}</h3>
              <p>{item.desc}</p><strong>{money(item.price)}</strong>
              <button aria-label={(hasOptions?'Choose options for ':'Add ')+item.name}
                onClick={()=>{select(i);modal.current.showModal();modal.current.scrollTop=0}}>
                <SlidersHorizontal size={17}/>{hasOptions?'Customize & add':'Add to bag'}
              </button>
            </div>
          </article>
        })}
      </div>
      <p className="menu-footnote">All prices are in Nigerian naira (₦). Every add-on is itemized in your bag before checkout. Extra cream, spice, vegetables and onions are free where noted.</p>
    </section>
    <dialog className="custom" ref={modal} aria-labelledby="dish-title" onClose={()=>select(null)}>
      {selected!==null && items[selected]?.available && <Customize index={selected} close={()=>modal.current.close()}
        add={(key,n)=>{add(key,n);showBag()}}/>}
    </dialog>
  </main>
}
