import {MessageCircle} from 'lucide-react'

export default function WhatsAppDraft({phone,text,children}){
  const digits=String(phone||'').replace(/\D/g,'').replace(/^0/,'234')
  if(!/^\d{10,15}$/.test(digits))return null
  return <a href={'https://wa.me/'+digits+'?text='+encodeURIComponent(text)}
    className="wa-draft" target="_blank" rel="noopener noreferrer">
    <MessageCircle size={18}/>{children}
  </a>
}
