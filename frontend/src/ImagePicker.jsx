import {useRef,useState} from 'react'
import {ImagePlus,X} from 'lucide-react'
import './image-picker.css'

export const imageSrc=url=>url?.startsWith('/api/')?(import.meta.env.VITE_API_URL||'')+url:url

export default function ImagePicker({label,image,setImage,disabled,existing}){
  const [error,setError]=useState('')
  const input=useRef(null)
  async function choose(event){
    const file=event.target.files[0]
    if(!file)return
    event.target.value=''
    setError('')
    setImage('')
    if(!['image/jpeg','image/png','image/webp'].includes(file.type))return setError('Choose a JPG, PNG or WebP image.')
    if(file.size>4194304)return setError('Choose an image of 4 MB or less.')
    setImage(null)
    try{
      const url=await new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result)
        reader.onerror=reject
        reader.readAsDataURL(file)
      })
      const photo=new Image()
      photo.src=url
      await photo.decode()
      setImage(url)
    }catch{
      setError('This file could not be read. Choose another photo.')
      setImage('')
    }
  }
  return <div className="image-picker">
    {(image||existing)&&<img src={image||imageSrc(existing)} alt={image?'Selected image preview':'Current menu photo'}/>}
    <input ref={input} type="file" hidden aria-label={label} accept="image/jpeg,image/png,image/webp" onChange={choose}/>
    <div>
      <button type="button" disabled={disabled||image===null} onClick={()=>input.current.click()}><ImagePlus size={19}/>{image===null?'Reading…':image?'Replace image':label}</button>
      {image&&<button type="button" aria-label="Remove selection" disabled={disabled} onClick={()=>setImage('')}><X size={18}/></button>}
    </div>
    <small>JPG, PNG or WebP · Up to 4 MB</small>
    {error&&<div role="alert">{error}</div>}
  </div>
}
