import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
export function seal(bytes,name,key){
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,iv)
  cipher.setAAD(Buffer.from(name))
  const data=Buffer.concat([cipher.update(bytes),cipher.final()])
  return Buffer.concat([iv,cipher.getAuthTag(),data])
}
export function open(bytes,name,key){
  const d=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12))
  d.setAAD(Buffer.from(name))
  d.setAuthTag(bytes.subarray(12,28))
  return Buffer.concat([d.update(bytes.subarray(28)),d.final()])
}
