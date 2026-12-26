import {storeMedia,download} from './media.js'
import express from 'express'
import {database} from './db.js'
import {validateImageDataUrl} from './uploads.js'

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
export async function stories(owner=false){
  const {rows}=await database().query(`select s.id,s.product_id,s.caption,s.mime from kitchen_stories s
    join products p on p.id=s.product_id where $1 or p.is_available order by s.featured_at desc,s.id`,[owner])
  return rows
}

export function storyRoutes(admin){
  admin.post('/stories',express.raw({type:['image/*','video/*'],limit:'4mb'}),async(req,res)=>{
    const {caption,product}=req.query
    const b=req.body,mime=req.get('content-type')
    if(typeof caption!=='string'||!caption.trim()||caption.length>60||!Number.isSafeInteger(+product)||+product<1||+product>2147483647||
       !Buffer.isBuffer(b)||b.length<12)return res.sendStatus(400)
    const valid=mime==='video/mp4'?b.toString('hex',4,8)==='66747970'&&/^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(b.toString('latin1',8,12)):
      mime==='video/webm'?b.readUInt32BE()===0x1a45dfa3&&b.subarray(0,128).includes('webm'):
      ['image/jpeg','image/png','image/webp'].includes(mime)&&validateImageDataUrl('data:'+mime+';base64,'+b.toString('base64')).ok
    if(!valid)return res.sendStatus(400)
    const result=await storeMedia('ck-stories',b,mime,key=>database().query(`insert into kitchen_stories(product_id,caption,mime,object_key)
      select id,$2,$3,$4 from products where id=$1 and is_available`,[product,caption.trim(),mime,key]))
    if(!result.rowCount)return res.sendStatus(409)
    res.status(201).json({saved:true})
  })
  admin.post('/stories/manage',async(req,res)=>{
    const {action,id}=req.body||{}
    if(!uuid.test(id)||!['first','remove'].includes(action))return res.sendStatus(400)
    const result=await database().query(action==='first'?
      'update kitchen_stories set featured_at=clock_timestamp() where id=$1':
      'delete from kitchen_stories where id=$1',[id])
    if(!result.rowCount)return res.sendStatus(404)
    res.json({saved:true})
  })
}

export async function storyMedia(req,res){
  if(!uuid.test(req.params.id))return res.sendStatus(404)
  const {rows:[row]}=await database().query(`select mime,object_key from kitchen_stories s
    join products p on p.id=s.product_id where s.id=$1 and p.is_available`,[req.params.id])
  if(!row)return res.sendStatus(404)
  row.content=await download('ck-stories',row.object_key)
  const size=row.content.length
  res.set({'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=120','Accept-Ranges':'bytes'}).type(row.mime)
  const ranges=req.range(size)
  if(ranges===-1)return res.set('Content-Range','bytes */'+size).status(416).end()
  if(ranges?.type==='bytes'&&ranges.length===1){
    const [{start,end}]=ranges
    return res.status(206).set('Content-Range',`bytes ${start}-${end}/${size}`).send(row.content.subarray(start,end+1))
  }
  res.send(row.content)
}
