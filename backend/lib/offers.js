import {database} from './db.js'

const today="(now() at time zone 'Africa/Lagos')::date"
const active='enabled and '+today+' between starts and ends'
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)
const date=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d

export async function listOffers(admin=false){
  const fields=admin?'o.*,o.starts::text starts,o.ends::text ends,'+today+'::text today':
    'o.id,o.kind,o.title,o.amount,o.percent,o.minimum,o.first_id,o.second_id,o.ends::text ends'
  const {rows}=await database().query('select '+fields+' from kitchen_offers o '+
    (admin?'':"where "+active+" and kind<>'code' ")+ 'order by o.ends,o.id')
  return rows
}

export async function manageOffer(req,res){
  const {id,action,kind,amount,minimum,percent,starts,ends,enabled,first_id,second_id}=req.body||{}
  const title=typeof req.body?.title==='string'?req.body.title.trim():''
  const code=kind==='code'&&typeof req.body.code==='string'?req.body.code.trim().toUpperCase():null
  const db=database()
  if(id!=null&&!validId(id))return res.sendStatus(400)
  if(action==='delete'&&id){
    await db.query('delete from kitchen_offers where id=$1',[id])
    return res.json({ok:true})
  }
  if(action==='toggle'&&id&&typeof enabled==='boolean'){
    const r=await db.query('update kitchen_offers set enabled=$1 where id=$2',[enabled,id])
    return r.rowCount?res.json({ok:true}):res.sendStatus(404)
  }
  if(!title||title.length>60||!['promotion','code','combo'].includes(kind)||
    (kind==='code'&&(!code||!/^[A-Z0-9_-]{3,24}$/.test(code)))||
    typeof enabled!=='boolean'||typeof percent!=='boolean'||!Number.isInteger(amount)||amount<1||
    amount>(percent?99:10000000)||!Number.isInteger(minimum)||minimum<0||minimum>10000000||
    !date(starts)||!date(ends)||starts>ends)return res.sendStatus(400)
  const combo=kind==='combo'
  if(combo){
    if(percent||first_id===second_id||![first_id,second_id].every(i=>Number.isInteger(i)&&i>0&&i<=2147483647))return res.sendStatus(400)
    const {rows}=await db.query('select price from products where is_available and id=any($1::int[])',[[first_id,second_id]])
    if(rows.length!==2||amount>=rows[0].price+rows[1].price)return res.sendStatus(400)
  }
  const args=[title,kind,code,percent,amount,combo?0:minimum,combo?first_id:null,combo?second_id:null,starts,ends,enabled]
  const fields='title,kind,code,percent,amount,minimum,first_id,second_id,starts,ends,enabled'
  const values='($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)'
  try{
    const result=id?await db.query('update kitchen_offers set ('+fields+')='+values+' where id=$12',[...args,id]):
      await db.query('insert into kitchen_offers('+fields+') values'+values,args)
    if(!result.rowCount)return res.sendStatus(404)
    res.json({ok:true})
  }catch(e){
    if(e.code==='23505')return res.sendStatus(409)
    throw e
  }
}

export function bestOffer(offers,items,products,subtotal){
  const quantities=new Map()
  for(const line of items)quantities.set(line.id,(quantities.get(line.id)||0)+line.quantity)
  const price=id=>products.find(p=>p.id===id)?.price||0
  let best={discount:0,title:null,usedCode:false}
  for(const o of offers){
    if(subtotal<o.minimum)continue
    let discount=o.percent?Math.floor(subtotal*o.amount/100):o.amount
    if(o.kind==='combo'){
      const sets=Math.min(quantities.get(o.first_id)||0,quantities.get(o.second_id)||0)
      discount=sets*(price(o.first_id)+price(o.second_id)-o.amount)
    }
    if(discount>best.discount&&discount<subtotal)best={discount,title:o.title,usedCode:o.kind==='code'}
  }
  return best
}

export async function calculateOffer(db,items,products,subtotal,code,lock=false){
  const key=typeof code==='string'?code.trim().toUpperCase().slice(0,25):''
  const {rows}=await db.query("select * from kitchen_offers where "+active+" and (code is null or code=$1) order by id"+(lock?' for share':''),[key])
  return bestOffer(rows,items,products,subtotal)
}
