import {database} from './db.js'

export const areas=['UI','Within Agbowo','Bodija','Ojoo','Ajibode','Dugbe']

export function validRates(fees){
  return !!fees&&Object.keys(fees).length===areas.length&&areas.every(name=>
    Number.isSafeInteger(fees[name])&&fees[name]>=0&&fees[name]<=100000)
}
export async function rates(db=database(),lock=false){
  const {rows:[row]}=await db.query("select value from settings where key='delivery_fees'"+(lock?' for share':''))
  const fees=JSON.parse(row.value)
  if(!validRates(fees))throw Error('Invalid delivery settings')
  return Object.fromEntries(areas.map(name=>[name,fees[name]]))
}
export async function saveRates(req,res){
  const {fees,previous}=req.body||{}
  if(!validRates(fees)||!validRates(previous))return res.sendStatus(400)
  const result=await database().query("update settings set value=$1 where key='delivery_fees' and value::jsonb=$2::jsonb",
    [JSON.stringify(fees),JSON.stringify(previous)])
  if(!result.rowCount)return res.sendStatus(409)
  res.json({fees})
}
