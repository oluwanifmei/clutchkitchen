import {useRef,useState} from 'react'
import {ArrowRight,Plus,Shuffle,Wallet,X} from 'lucide-react'
import {money} from './MenuPage'
import './finder.css'

export default function MealFinder({available,addMeal}){
  const dialog=useRef(null)
  const [budget,setBudget]=useState(2500)
  const [category,pick]=useState('')
  const [drink,setDrink]=useState(false)
  const [index,show]=useState(0)
  const drinks=available.filter(p=>p.category==='Zobo').sort((a,b)=>b.price-a.price)
  const meals=available.filter(p=>p.category!=='Zobo'&&p.name!=='Single Egg')
  const choices=meals.filter(p=>!category||p.category===category).map(food=>{
    const juice=drink&&drinks.find(d=>d.price+food.price<=budget)
    if(drink&&!juice||food.price>budget)return null
    return {food,juice,total:food.price+(juice?juice.price:0)}
  }).filter(Boolean).sort((a,b)=>b.total-a.total)
  const match=choices[index%choices.length]
  if(!meals.length)return null
  return <section className="finder" aria-label="Meal finder">
    <div className="finder-strip">
      <div className="finder-shots" aria-hidden="true">{[...new Set(meals.map(m=>m.category))].slice(0,3).map(c=><img key={c} loading="lazy" alt="" src={meals.find(m=>m.category===c).image}/>)}</div>
      <div><strong>What’s your budget?</strong><span>Pick a craving. We’ll find a meal that fits.</span></div>
      <button onClick={()=>dialog.current.showModal()}>Find my meal <ArrowRight size={17}/></button>
    </div>
    <dialog ref={dialog} aria-label="Find my meal" className="finder-dialog">
      <div className="finder-title"><div><span><Wallet size={15}/> MEAL FINDER</span><strong>Find your bite.</strong></div>
        <button aria-label="Close meal finder" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      <div className="finder-body">
        <fieldset><legend>My food budget</legend>
          <div>{[1500,2000,2500,3000,4000].map(n=><button key={n} aria-pressed={budget===n} onClick={()=>{setBudget(n);show(0)}}>{money(n)}</button>)}</div>
        </fieldset>
        <fieldset><legend>I’m craving</legend>
          <div>{['',...new Set(meals.map(m=>m.category))].map(c=><button key={c} aria-pressed={category===c} onClick={()=>{pick(c);show(0)}}>{c||'Anything'}</button>)}</div>
        </fieldset>
        {!!drinks.length&&<label><input type="checkbox" checked={drink} onChange={e=>{setDrink(e.target.checked);show(0)}}/>Include chilled Zobo within my budget</label>}
        <div aria-live="polite">
          {match?<div className="finder-result" key={match.food.id}>
            <img alt="" src={match.food.image}/>
            <div><b>{match.food.name}</b>{match.juice&&<span>+ {match.juice.name}</span>}
              <strong>{money(match.total)}</strong>
              <span>{budget===match.total?'Right on budget':money(budget-match.total)+' left in your budget'}</span></div>
          </div>:<div className="finder-empty">No match just yet. Try another craving, a higher budget{drink?' or skip the drink':''}.</div>}
        </div>
        {match&&<div className="finder-buttons">
          {choices.length>1&&<button onClick={()=>show((index+1)%choices.length)}><Shuffle size={16}/>Another pick</button>}
          <button onClick={()=>{dialog.current.close();addMeal(match.juice?[match.food.i,match.juice.i]:[match.food.i])}}><Plus size={17}/>Add to bag</button>
        </div>}
        <span className="finder-note">Standard portions only. Delivery, extras and discounts are separate. <a href="/menu">Customise on the menu</a></span>
      </div>
    </dialog>
  </section>
}
