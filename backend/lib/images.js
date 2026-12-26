import {storeMedia,download} from './media.js'
import {database} from './db.js'
import {validateImageDataUrl} from './uploads.js'

export const menuPath=/^\/api\/menu-images\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

export async function menuUpload(req,res){
  const image=validateImageDataUrl(req.body?.image)
  if(!image.ok)return res.status(400).json({error:image.error})
  const {rows:[row]}=await storeMedia('ck-menu',image.buffer,image.mime,key=>
    database().query('insert into kitchen_images (mime,object_key) values($1,$2) returning id',[image.mime,key]))
  res.status(201).json({url:'/api/menu-images/'+row.id})
}

async function sendImage(res,row,bucket){
  if(!row)return res.sendStatus(404)
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"})
  return res.type(row.mime).send(await download(bucket,row.object_key))
}
export async function menuImage(req,res){
  if(!menuPath.test('/api/menu-images/'+req.params.id))return res.sendStatus(404)
  const {rows}=await database().query('select mime,object_key from kitchen_images where id=$1 and order_id is null',[req.params.id])
  return sendImage(res,rows[0],'ck-menu')
}
export async function proofImage(req,res){
  const {rows}=await database().query('select i.mime,i.object_key from kitchen_images i join orders o on o.id=i.order_id where o.order_number=$1',[req.params.reference])
  return sendImage(res,rows[0],'ck-receipts')
}
