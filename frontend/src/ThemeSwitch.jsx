import {useEffect,useState} from 'react'
import {Moon,Sun} from 'lucide-react'

function apply(dark){
  const mode=dark?'dark':'light'
  document.documentElement.dataset.theme=mode
  document.querySelector('meta[name="theme-color"]').content=dark?'#081b1d':'#005958'
  return mode
}

export default function ThemeSwitch(){
  const [dark,setDark]=useState(()=>document.documentElement.dataset.theme==='dark')
  useEffect(()=>{
    const sync=e=>{
      if(e.key==='ck-theme'||e.key===null){
        const value=e.newValue==='dark'
        apply(value)
        setDark(value)
      }
    }
    window.addEventListener('storage',sync)
    return ()=>window.removeEventListener('storage',sync)
  },[])
  function toggle(){
    const mode=apply(!dark)
    setDark(!dark)
    try{localStorage.setItem('ck-theme',mode)}catch{}
  }
  return <button type="button" className="theme-switch" aria-label="Dark mode" aria-pressed={dark}
    title={dark?'Switch to light mode':'Switch to dark mode'} onClick={toggle}>
    <Moon aria-hidden size={19}/><Sun aria-hidden size={20}/>
  </button>
}
