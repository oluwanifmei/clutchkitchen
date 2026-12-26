import {createPortal} from 'react-dom'
import {createContext,useContext,useEffect,useRef,useState} from 'react'
import {ArrowRight,Heart,MapPin,Plus,Pencil,Trash2,X,Check} from 'lucide-react'
import {accountRequest} from './Account'
import './saved.css'

const Saved=createContext(null)
export const useSaved=()=>useContext(Saved)
export const fees={'Zone A':800,'Zone B':1500,'Zone C':2200}

export function SavedProvider({user,children}){
  const customer=user?.role==='customer'
  const account=customer?user.accountId:null
  const [state,setState]=useState({})
  const [toast,notify]=useState('')
  const [pending,setPending]=useState(null)
  const current=useRef(account)
  current.current=account
  const ids=state.owner===account?state.ids||[]:[]
  const loading=user===undefined||customer&&state.owner!==account
  useEffect(()=>{
    if(!toast)return
    const timer=setTimeout(()=>notify(''),2600)
    return ()=>clearTimeout(timer)
  },[toast])
  useEffect(()=>{
    let live=true
    setPending(null)
    notify('')
    if(!account){setState({});return}
    accountRequest('account/saved/favourites').then(({ids})=>{
      if(live)setState({owner:account,ids})
    }).catch(()=>{if(live)setState({owner:account,failed:true})})
    return ()=>{live=false}
  },[account])
  async function toggle(item){
    if(!customer){document.querySelector('.account-open')?.click();return}
    if(loading||pending)return
    if(state.failed){notify('Refresh the page to reload favourites.');return}
    const saved=!ids.includes(item.id)
    setPending(item.id)
    try{
      await accountRequest('account/saved/favourites',{id:item.id,saved})
      if(current.current!==account)return
      setState({owner:account,ids:saved?[...ids,item.id]:ids.filter(id=>id!==item.id)})
      notify(saved?'Saved to favourites':'Removed from favourites')
    }catch{if(current.current===account)notify('Could not update favourites. Please try again.')}
    finally{if(current.current===account)setPending(null)}
  }
  return <Saved.Provider value={{ids,toggle,pending,loading,customer,admin:user?.role==='admin',failed:state.failed}}>
    {children}
    <div className="saved-announcement" role="status">{toast&&<span key={toast}>{toast}</span>}</div>
  </Saved.Provider>
}

export function Favourite({item}){
  const {ids,toggle,pending,loading,customer,admin}=useSaved()
  if(admin||!item.id)return null
  const active=ids.includes(item.id)
  const label=customer?(active?'Remove from favourites':'Save to favourites'):'Sign in to save favourites'
  return <button className="save-heart" type="button" aria-label={label+' · '+item.name}
    title={label} aria-pressed={active} aria-busy={pending===item.id}
    disabled={loading||!!pending} onClick={()=>toggle(item)}>
    <Heart size={20} fill={active?'currentColor':'none'}/>
  </button>
}

const blank={label:'',address:'',zone:''}
export function AddressBook({select,draft}){
  const dialog=useRef(null)
  const [rows,list]=useState([])
  const [editing,edit]=useState(null)
  const [removing,remove]=useState(null)
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const [loaded,ready]=useState(false)
  async function open(){
    dialog.current.showModal()
    wait(true);warn('');edit(null);remove(null);ready(false);list([])
    try{
      const data=await accountRequest('account/saved/addresses')
      list(data.addresses);ready(true)
    }catch{warn('Unable to load addresses. Close and try again.')}
    finally{wait(false)}
  }
  async function save(action,id,data={}){
    if(busy)return
    wait(true);warn('')
    try{
      const row=await accountRequest('account/saved/addresses',{...data,id,action})
      if(action==='delete')list(rows.filter(r=>r.id!==id))
      else list(id?rows.map(r=>r.id===id?row:r):[...rows,row])
      edit(null);remove(null)
    }catch(err){
      warn(({'409':'Use a different label or remove an address if you have five.','404':'This address changed. Reopen your address book.','401':'Please sign in again.'})[err.message]||'Could not save changes. Check the details and try again.')
    }finally{wait(false)}
  }
  function submit(e){
    e.preventDefault();e.stopPropagation()
    const data=Object.fromEntries(new FormData(e.currentTarget))
    save(editing.id?'edit':'add',editing.id,data)
  }
  return <>
    <button type="button" className={select?'address-launch':'member-link'} disabled={busy} onClick={open}>
      <MapPin size={19}/>{select?'Choose a saved address':'Saved addresses'}<ArrowRight size={17}/>
    </button>
    {createPortal(<dialog ref={dialog} className="address-book" aria-label="Saved addresses">
      <div className="address-head"><div><small>YOUR DELIVERY BOOK</small>
        <h2>{editing?(editing.id?'Edit':'New'):'Saved'} <em>{editing?'address':'addresses'}</em></h2></div>
        <button type="button" aria-label="Close addresses" onClick={()=>dialog.current.close()}><X size={19}/></button>
      </div>
      <div className="address-body">
        {!loaded&&busy&&<div role="status">Loading addresses…</div>}
        {loaded&&(editing?<form onSubmit={submit} className="address-edit">
          <label>Label<input required name="label" maxLength={32} pattern=".*\S.*" defaultValue={editing.label} placeholder="Home, work or hostel"/></label>
          <label>Delivery address<input required name="address" maxLength={240} pattern=".*\S.*" defaultValue={editing.address} placeholder="House number, street and area" autoComplete="street-address"/></label>
          <label>Delivery zone<select name="zone" required defaultValue={editing.zone}>
            <option value="">Select a zone</option>
            {Object.entries(fees).map(([zone,cost])=><option key={zone} value={zone}>{zone} · ₦{cost.toLocaleString('en-NG')}</option>)}
          </select></label>
          <button className="address-primary" disabled={busy}><Check size={18}/>{busy?'Saving…':'Save address'}</button>
          <button type="button" disabled={busy} onClick={()=>{edit(null);warn('')}}>Cancel</button>
        </form>:<>
          <div className="address-count">{rows.length} of 5 saved</div>
          {!rows.length&&<div className="address-empty"><MapPin size={31}/>Save a delivery spot to fill in your address and zone at checkout.</div>}
          {rows.map(row=><div className="address-row" key={row.id}>
            <div className="address-title"><strong>{row.label}</strong><small>{row.zone} · ₦{fees[row.zone].toLocaleString('en-NG')}</small></div>
            <div>{row.address}</div>
            {removing===row.id?<div className="address-tools">Remove this address?
              <button type="button" disabled={busy} onClick={()=>remove(null)}>Keep</button>
              <button type="button" disabled={busy} onClick={()=>save('delete',row.id)}>Remove</button>
            </div>:<div className="address-tools">
              {select&&<button type="button" className="address-primary" disabled={busy} onClick={()=>{select(row);dialog.current.close()}}>Use address</button>}
              <button type="button" aria-label={'Edit '+row.label} disabled={busy} onClick={()=>{warn('');edit(row)}}><Pencil size={16}/>Edit</button>
              <button type="button" aria-label={'Delete '+row.label} disabled={busy} onClick={()=>{warn('');remove(row.id)}}><Trash2 size={16}/></button>
            </div>}
          </div>)}
          {rows.length<5&&<button type="button" className="address-primary" disabled={busy} onClick={()=>{warn('');edit({...blank,...draft});remove(null)}}><Plus size={18}/>Add address</button>}
        </>)}
        {error&&<div role="alert">{error}</div>}
      </div>
    </dialog>,document.body)}
  </>
}
