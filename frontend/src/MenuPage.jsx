import {useState,useRef,useEffect} from 'react'
import {Plus,Minus,X,SlidersHorizontal} from 'lucide-react'
import './menu.css'

export const money = n => '₦'+n.toLocaleString('en-NG')
const wrap = {
  category:'Shawarma', option:'Heat level', choices:['Regular','Mild','Hot'],
  extras:{'Extra sausage':500,'Cheese':400,'Garlic sauce':200}
}
export const items=[
  {...wrap,name:'Chicken shawarma',price:3500,image:'/10.jpg',desc:'Grilled chicken, crunchy slaw and garlic sauce'},
  {...wrap,name:'Double beef shawarma',price:4500,image:'/3.jpg',desc:'Peppered beef, two sausages and house sauce'},
  {name:'Egg & cheese toast',price:2200,image:'/22.jpg',desc:'Golden toast, folded eggs and melted cheese',
   category:'Toast',option:'Toast level',choices:['Golden','Light','Crispy'],extras:{'Extra egg':400,'Cheese':400,'Sausage':500}},
  {name:'Puff-puff',price:1200,image:'/33.jpg',desc:'Six warm bites with a dusting of sugar',
   category:'Small chops',option:'Finish',choices:['Sugar','Plain','Cinnamon'],extras:{'Chocolate drizzle':300,'Caramel dip':300}}
]
export function line(key){
  const [i,c=0,...extras]=String(key).split(':')
  const item=items[i]
  return {...item,details:[item.choices[c],...extras].join(' · '),
    price:extras.reduce((sum,x)=>sum+item.extras[x],item.price)}
}

function Customize({index,add,close}){
  const item=items[index]
  const [choice,choose]=useState(0)
  const [extras,setExtras]=useState([])
  const [quantity,setQuantity]=useState(1)
  const key=choice||extras.length?[index,choice,...extras].join(':'):String(index)
  return <>
    <img className="dish-photo" src={item.image} alt=""/>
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
      {!item.portions&&Object.keys(item.extras).length>0&&<fieldset><legend>Extra toppings</legend>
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
  const [filter,setFilter]=useState(()=>location.hash==='#indomie'?'Indomie':'All')
  const [selected,select]=useState(null)
  const modal=useRef(null)
  useEffect(()=>{
    if(selected!==null&&!items[selected]?.available)modal.current.close()
    if(filter!=='All'&&!items.some(i=>i.available&&i.category===filter))setFilter('All')
  })
  const categories=[...new Set(items.filter(i=>i.available!==false).map(i=>i.category))]
  return <main id="top" className="catalog">
    <div className="menu-intro"><section>
      <div className="menu-kicker">Clutch Kitchen</div>
      <h1>Our <em>menu</em></h1>
      <p>Pick your bite. Make it yours.</p>
    </section></div>
    <section className="selection">
      <div className="choices" aria-label="Categories" role="group">
        {['All',...categories].map(name=>
          <button key={name} aria-pressed={name===filter} onClick={()=>{setFilter(name);history.replaceState(null,'',name==='Indomie'?'#indomie':location.pathname)}}>{name}</button>)}
      </div>
      <p className="menu-count" role="status">Available today · {items.filter(item=>item.available!==false&&(filter==='All'||item.category===filter)).length} {filter==='All'?'on the menu':'in '+filter}</p>
      <div className="dishes" key={filter}>
        {items.map((item,i)=>item.available!==false&&(filter==='All'||item.category===filter)&&
          <article key={i}>
            <div className="menu-photo"><img src={item.image} alt={item.name}/></div>
            <div><small>{item.category}</small><h3>{item.name}</h3>
              <p>{item.desc}</p><strong>{money(item.price)}</strong>
              <button aria-label={'Customize '+item.name}
                onClick={()=>{select(i);modal.current.showModal();modal.current.scrollTop=0}}>
                <SlidersHorizontal size={17}/>Customize
              </button>
            </div>
          </article>)}
      </div>
      <small>Photos for illustration</small>
    </section>
    <dialog className="custom" ref={modal} aria-labelledby="dish-title" onClose={()=>select(null)}>
      {selected!==null && items[selected]?.available && <Customize index={selected} close={()=>modal.current.close()}
        add={(key,n)=>{add(key,n);showBag()}}/>}
    </dialog>
  </main>
}
