import {useState,useRef,useEffect} from 'react'
import {Plus,Minus,X,SlidersHorizontal} from 'lucide-react'
import './menu.css'

export const money = n => '₦'+n.toLocaleString('en-NG')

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
  // Risky Burger
  {...burgerOpts,name:'Risky Burger — Small Bread (¼) · 1 Egg',price:1100,image:'/risky-burger.svg',featured:false,sortOrder:1,
    desc:'Small bread (¼) with 1 egg included. Add extra egg (₦1,500 total), sausage or protein fillings. Extra cream & spice free on request.'},
  {...burgerOpts,name:'Risky Burger — Medium Bread (⅓) · 2 Eggs',price:1600,image:'/risky-burger.svg',featured:true,sortOrder:2,
    desc:'Medium bread (⅓) with 2 eggs included. Add extra egg (₦2,000 total), sausage or protein fillings. Extra cream & spice free on request.'},
  {...burgerOpts,name:'Risky Burger — Big Bread (½) · 2 Eggs',price:1800,image:'/risky-burger.svg',featured:false,sortOrder:3,
    desc:'Big bread (½) with 2 eggs included. Add extra egg (₦2,200 total), sausage or protein fillings. Extra cream & spice free on request.'},

  // Shawarma
  {...shawarmaOpts,name:'Shawarma — No Sausage',price:2000,image:'/10.jpg',featured:false,sortOrder:1,
    desc:'Classic grilled shawarma wrap, no sausage. Extra cream is free on request.'},
  {...shawarmaOpts,name:'Shawarma — 1 Sausage',price:2500,image:'/10.jpg',featured:false,sortOrder:2,
    desc:'Grilled shawarma wrap with 1 juicy sausage. Extra cream is free on request.'},
  {...shawarmaOpts,name:'Shawarma — 2 Sausages',price:3000,image:'/10.jpg',featured:true,sortOrder:3,
    desc:'Grilled shawarma wrap loaded with 2 sausages. Extra cream is free on request.'},
    {...shawarmaOpts,name:'Shawarma — Extra Filling',price:4000,image:'/10.jpg',featured:false,sortOrder:4,
    desc:'Loaded shawarma wrap packed with extra filling. Extra cream is free on request.'},

  // Noodles
  {...noodleOpts,name:'Noodles — 1 Pack',price:600,image:'/indomie.jpg',featured:false,sortOrder:1,
    desc:'One pack of freshly cooked noodles. Veggies, onions & extra spicy are FREE on request. Add eggs, proteins or plantain below.'},
  {...noodleOpts,name:'Noodles — 2 Packs + 1 Egg',price:1500,image:'/indomie.jpg',featured:true,sortOrder:2,
    desc:'Two packs of noodles with 1 egg included. Veggies, onions & extra spicy are FREE on request. Customize with proteins & sides.'},
  {category:'Noodles',option:'Preparation',choices:['Fried','Boiled'],extras:{},name:'Single Egg',price:500,image:'/indomie.jpg',featured:false,sortOrder:3,
    desc:'One egg prepared fried or boiled — great on its own or alongside noodles.'},

  // Drinks (Zobo) — Medium intentionally omitted until price is confirmed
  {category:'Zobo',option:'Serving',choices:['Chilled'],extras:{},name:'Zobo — Small',price:250,image:'/zobo.svg',featured:false,sortOrder:1,
    desc:'Chilled homemade spiced hibiscus drink (small bottle).'},
  {category:'Zobo',option:'Serving',choices:['Chilled'],extras:{},name:'Zobo — Big',price:500,image:'/zobo.svg',featured:false,sortOrder:2,
    desc:'Chilled homemade spiced hibiscus drink (big bottle).'}
]

export function line(key){
  const [i,c=0,...extras]=String(key).split(':')
  const item=items[i]
  return {...item,details:[item.choices[c],...extras].join(' · '),
    price:extras.reduce((sum,x)=>sum+(item.extras[x]||0),item.price)}
}

function Customize({index,add,close}){
  const item=items[index]
  const [choice,choose]=useState(0)
  const [extras,setExtras]=useState([])
  const [quantity,setQuantity]=useState(1)
  const key=choice||extras.length?[index,choice,...extras].join(':'):String(index)
  return <>
    <img className="dish-photo" src={item.image} alt={item.name}/>
    <button className="dismiss" onClick={close} aria-label="Close customization"><X/></button>
    <div className="options">
      <h3 id="dish-title">{item.name}</h3>
      <small>{item.desc}</small>
      {item.choices.length>1&&<fieldset><legend>{item.option}</legend>
        <div className="choices">{item.choices.map((label,i)=>
          <button key={label} aria-pressed={choice===i} onClick={()=>choose(i)}>{label}</button>)}</div>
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
      {!item.portions&&Object.keys(item.extras).length>0&&<fieldset><legend>Add-ons &amp; extras</legend>
        {Object.entries(item.extras).map(([name,price])=>
          <label key={name}><input type="checkbox" checked={extras.includes(name)}
            onChange={e=>setExtras(e.target.checked?[...extras,name].sort():extras.filter(x=>x!==name))}/>
            {name}<b>+{money(price)}</b></label>)}
      </fieldset>}
    </div>
    <div className="order-row">
      <button aria-label="Decrease quantity" disabled={quantity===1} onClick={()=>setQuantity(quantity-1)}><Minus size={18}/></button>
      {quantity}
      <button aria-label="Increase quantity" onClick={()=>setQuantity(quantity+1)}><Plus size={18}/></button>
      <button className="confirm" onClick={()=>{add(key,quantity);close()}}>Add to bag · {money(line(key).price*quantity)}</button>
    </div>
  </>
}

export default function MenuPage({add,showBag}){
  const [filter,setFilter]=useState(()=>{
    const h=location.hash.toLowerCase()
    if(h==='#noodles'||h==='#indomie')return 'Noodles'
    if(h==='#shawarma')return 'Shawarma'
    if(h==='#burger'||h==='#risky-burger')return 'Risky Burger'
    if(h==='#drinks'||h==='#zobo')return 'Zobo'
    return 'All'
  })
  const [selected,select]=useState(null)
  const modal=useRef(null)
  const availableItems=items.map((item,i)=>item&&item.available!==false?{item,i}:null).filter(Boolean)
  useEffect(()=>{
    if(selected!==null&&!items[selected]?.available)modal.current?.close()
    if(filter!=='All'&&!availableItems.some(({item})=>item.category===filter))setFilter('All')
  })
  const order=['Risky Burger','Shawarma','Noodles','Zobo']
  const categoryPosition=category=>order.includes(category)?order.indexOf(category):order.length
  const found=[...new Set(availableItems.map(({item})=>item.category))]
  const categories=[...order.filter(c=>found.includes(c)),...found.filter(c=>!order.includes(c))]
  const visible=availableItems.filter(({item})=>filter==='All'||item.category===filter)
    .sort((a,b)=>categoryPosition(a.item.category)-categoryPosition(b.item.category)||
      (a.item.sortOrder??a.item.id??a.i)-(b.item.sortOrder??b.item.id??b.i))
  const countIn=cat=>cat==='All'?availableItems.length:availableItems.filter(({item})=>item.category===cat).length
  const hashFor=name=>({Noodles:'#noodles',Shawarma:'#shawarma','Risky Burger':'#risky-burger',Zobo:'#zobo'})[name]||location.pathname
  return <main id="top" className="catalog">
    <div className="menu-intro"><section>
      <div className="menu-kicker">Clutch Kitchen · The official menu</div>
      <h1>Make it <em>your clutch.</em></h1>
      <p>Start with a favourite, add your extras, then review everything in your bag.</p>
      <a className="menu-order-link" href="#menu-items">Browse the menu <span aria-hidden="true">↓</span></a>
    </section></div>
    <section className="selection" id="menu-items">
      <nav className="menu-categories" aria-label="Menu categories">
        {['All',...categories].map(name=>
          <button key={name} aria-pressed={name===filter} onClick={()=>{
            setFilter(name)
            history.replaceState(null,'',name==='All'?location.pathname:hashFor(name))
          }}>{name}<small>{countIn(name)}</small></button>)}
      </nav>
      <div className="menu-meta"><p className="menu-count" role="status">
        {filter==='All'?`${items.filter(item=>item&&item.available!==false).length} menu choices`:`${visible.length} ${visible.length===1?'choice':'choices'} in ${filter}`}
      </p><a href="/catering">Planning for a group? Explore catering packages →</a></div>
      <div className="dishes" key={filter}>
        {visible.map(({item,i})=>{
          const extraCount=Object.keys(item.extras||{}).length
          const hasOptions=extraCount>0||item.choices.length>1
          return <article key={i}>
            <div className="menu-photo"><img src={item.image} alt={item.name} loading="lazy"/></div>
            <div><small>{item.category}{extraCount>0?' · '+extraCount+' add-ons':''}</small><h3>{item.name}</h3>
              <p>{item.desc}</p><strong>{money(item.price)}</strong>
              <button aria-label={(hasOptions?'Choose options for ':'Add ')+item.name}
                onClick={()=>{select(i);modal.current.showModal();modal.current.scrollTop=0}}>
                <SlidersHorizontal size={17}/>{hasOptions?'Choose options':'Add to bag'}
              </button>
            </div>
          </article>
        })}
      </div>
      <p className="menu-footnote">All prices are in Nigerian naira (₦). Add-on prices are shown before you add an item. Extra cream, spice, vegetables and onions are free where noted.</p>
    </section>
    <dialog className="custom" ref={modal} aria-labelledby="dish-title" onClose={()=>select(null)}>
      {selected!==null && items[selected]?.available && <Customize index={selected} close={()=>modal.current.close()}
        add={(key,n)=>{add(key,n);showBag()}}/>}
    </dialog>
  </main>
}
