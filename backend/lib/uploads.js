import {createHash,randomUUID} from 'node:crypto'

export const MAX_IMAGE_BYTES=4*1024*1024 // 4 MB
const ALLOWED_MIME=new Set(['image/jpeg','image/png','image/webp'])

export function uploadsReady(){
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim()&&
    process.env.CLOUDINARY_API_KEY?.trim()&&
    process.env.CLOUDINARY_API_SECRET?.trim()
  )
}

function hasValidMagicBytes(buf,mime){
  if(buf.length<12)return false
  if(mime==='image/jpeg')return buf[0]===0xff&&buf[1]===0xd8&&buf[2]===0xff
  if(mime==='image/png'){
    return buf[0]===0x89&&buf[1]===0x50&&buf[2]===0x4e&&buf[3]===0x47&&
           buf[4]===0x0d&&buf[5]===0x0a&&buf[6]===0x1a&&buf[7]===0x0a
  }
  if(mime==='image/webp'){
    return buf.subarray(0,4).toString('ascii')==='RIFF'&&
           buf.subarray(8,12).toString('ascii')==='WEBP'
  }
  return false
}

export function validateImageDataUrl(dataUrl){
  if(typeof dataUrl!=='string')return {ok:false,error:'Please choose an image file.'}
  const match=dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/)
  if(!match)return {ok:false,error:'Only JPG, PNG, or WebP images are allowed.'}
  const mime=match[1]
  if(!ALLOWED_MIME.has(mime))return {ok:false,error:'Unsupported image type.'}
  const cleanB64=match[2].replace(/\s+/g,'')
  const buffer=Buffer.from(cleanB64,'base64')
  if(!buffer.length||buffer.length>MAX_IMAGE_BYTES){
    return {ok:false,error:'Image must be 4 MB or smaller.'}
  }
  if(!hasValidMagicBytes(buffer,mime)){
    return {ok:false,error:'That file does not look like a valid JPG, PNG, or WebP image.'}
  }
  return {ok:true,mime,buffer,dataUrl:`data:${mime};base64,${cleanB64}`}
}

export function signCloudinaryParams(params,apiSecret){
  const payload=Object.keys(params)
    .filter(k=>params[k]!==undefined&&params[k]!==null&&params[k]!=='')
    .sort()
    .map(k=>`${k}=${params[k]}`)
    .join('&')
  return createHash('sha1').update(payload+apiSecret).digest('hex')
}

export function isAllowedUploadedImageUrl(url){
  if(typeof url!=='string'||url.length>500)return false
  try{
    const parsed=new URL(url)
    return parsed.protocol==='https:'&&parsed.hostname==='res.cloudinary.com'
  }catch{
    return false
  }
}

export async function uploadToCloudinary({dataUrl,folder='clutch-kitchen/menu',publicId}){
  if(!uploadsReady()){
    const err=new Error('Image uploads are not configured yet.')
    err.status=503
    throw err
  }
  const check=validateImageDataUrl(dataUrl)
  if(!check.ok){
    const err=new Error(check.error)
    err.status=400
    throw err
  }
  const cloudName=process.env.CLOUDINARY_CLOUD_NAME.trim()
  const apiKey=process.env.CLOUDINARY_API_KEY.trim()
  const apiSecret=process.env.CLOUDINARY_API_SECRET.trim()
  const timestamp=Math.floor(Date.now()/1000)
  const id=publicId||randomUUID()
  const signedParams={folder,public_id:id,timestamp}
  const signature=signCloudinaryParams(signedParams,apiSecret)

  const form=new URLSearchParams({
    file:check.dataUrl,
    api_key:apiKey,
    timestamp:String(timestamp),
    folder,
    public_id:id,
    signature
  })

  const res=await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString(),
    signal:AbortSignal.timeout(20000)
  })
  const data=await res.json().catch(()=>({}))
  if(!res.ok||!data.secure_url||!isAllowedUploadedImageUrl(data.secure_url)){
    const err=new Error('Could not upload image right now. Please try again.')
    err.status=502
    throw err
  }
  return {url:data.secure_url,width:data.width,height:data.height}
}
