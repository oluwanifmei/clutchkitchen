import {database} from './db.js'
import {validateImageDataUrl,uploadToCloudinary,uploadsReady} from './uploads.js'

export const menuPath=/^\/api\/menu-images\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

export async function menuUpload(req,res){
  if(uploadsReady())return res.status(201).json(await uploadToCloudinary({dataUrl:req.body?.image}))
  const image=validateImageDataUrl(req.body?.image)
  if(!image.ok)return res.status(400).json({error:image.error})
  const {rows:[row]}=await database().query('insert into kitchen_images (mime,content) values($1,$2) returning id',[image.mime,image.buffer])
  res.status(201).json({url:'/api/menu-images/'+row.id})
}

function sendImage(res,row){
  if(!row)return res.sendStatus(404)
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"})
  return res.type(row.mime).send(row.content)
}
export async function menuImage(req,res){
  if(!menuPath.test('/api/menu-images/'+req.params.id))return res.sendStatus(404)
  const {rows}=await database().query('select mime,content from kitchen_images where id=$1 and order_id is null',[req.params.id])
  return sendImage(res,rows[0])
}
export async function proofImage(req,res){
  const {rows}=await database().query('select i.mime,i.content from kitchen_images i join orders o on o.id=i.order_id where o.order_number=$1',[req.params.reference])
  return sendImage(res,rows[0])
}
