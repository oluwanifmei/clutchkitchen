import {useEffect,useState} from 'react'
import {Smartphone} from 'lucide-react'
import {accountRequest} from './Account'

export default function DeviceAlerts(){
  const supported='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window
  const [status,setStatus]=useState(null)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const request=(action,device)=>accountRequest('admin/push',{action,device})
  async function check(){
    const worker=await navigator.serviceWorker.getRegistration('/admin')
    const device=await worker?.pushManager.getSubscription()
    const info=await request('status',device)
    setStatus(info)
    setMessage('')
  }
  useEffect(()=>{if(supported)check().catch(()=>setMessage('Could not check device alerts.'))},[])
  async function change(action){
    setBusy(true)
    try{
      if(!status)return await check()
      if(action==='enable'&&await Notification.requestPermission()!=='granted'){
        setMessage('Allow notifications in your browser settings, then try again.')
        return
      }
      await navigator.serviceWorker.register('/owner-push.js',{scope:'/admin'})
      const {pushManager}=await navigator.serviceWorker.ready
      let device=await pushManager.getSubscription()
      if(action==='test'&&device){
        await request('test',device)
        setMessage('Lock your phone now. A test alert is due in 15 seconds.')
        return
      }
      if(action==='disable'){
        if(device){await request(action,device);await device.unsubscribe()}
      }else{
        const key=Uint8Array.from(atob(status.publicKey.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0))
        if(device&&String(new Uint8Array(device.options.applicationServerKey))!==String(key)){
          await device.unsubscribe()
          device=null
        }
        device??=await pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
        await request(action,device)
      }
      setStatus({...status,enabled:action==='enable'})
      setMessage(action==='enable'?'Test sent. Check your notifications and sound settings.':'Device alerts off.')
    }catch{setMessage('Could not update alerts. Check your connection and notification permissions.')}
    finally{setBusy(false)}
  }
  if(!supported)return <span>For lock-screen alerts on iPhone or iPad, add this dashboard to your Home Screen and open it there.</span>
  return <div className="ck-device">
    <div><strong>Lock-screen alerts{status?.enabled?' · On':''}</strong>
    <span>Personal devices only. Alerts continue after sign-out until switched off. Sound follows device settings.</span>
    <span role="status">{message}</span></div>
    <button disabled={busy||(!status&&!message)} onClick={()=>change(status?.enabled?'test':'enable')}><Smartphone size={16}/>{!status?'Check alerts':status.enabled?'Test in 15s':'Enable alerts'}</button>
    {status?.enabled&&<button disabled={busy} onClick={()=>change('disable')}>Turn off alerts</button>}
  </div>
}
