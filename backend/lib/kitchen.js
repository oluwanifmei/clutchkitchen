import {database} from './db.js'

const names=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
const validTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
const format=t=>((Number(t.slice(0,2))+11)%12+1)+t.slice(2)+(minute(t)<720?' AM':' PM')

export function validKitchen(data){
  if(!data||typeof data.paused!=='boolean'||typeof data.automatic!=='boolean'||
    !Number.isSafeInteger(data.revision)||data.revision<0||
    !(data.minutes===null||Number.isInteger(data.minutes)&&data.minutes>=1&&data.minutes<=240)||
    !Array.isArray(data.days)||data.days.length!==7)return false
  const days=data.days
  if(data.automatic&&!days.some(Boolean))return false
  if(!days.every(d=>d===null||Array.isArray(d)&&d.length===2&&d.every(validTime)&&d[0]!==d[1]))return false
  return days.every((d,i)=>{
    const next=days[(i+1)%7]
    return !d||!next||d[0]<d[1]||d[1]<=next[0]
  })
}

export function availability(data,now=new Date()){
  if(!validKitchen(data))throw Error('Invalid kitchen schedule')
  const {days,automatic,paused,minutes}=data
  // Ibadan uses West Africa Time (UTC+1) year-round, independent of the host clock zone.
  const local=new Date(now.getTime()+3600000)
  const today=(local.getUTCDay()+6)%7
  const time=local.getUTCHours()*60+local.getUTCMinutes()
  let open=!automatic,detail=''
  if(automatic){
    for(let offset=-1;offset<=7;offset++){
      const index=(today+offset+7)%7
      const shift=days[index]
      if(!shift)continue
      const [start,end]=shift.map(minute)
      const until=offset+(end<start?1:0)
      if(time>=offset*1440+start&&time<until*1440+end){
        open=true
        detail='Closes '+(until?'tomorrow ':'')+format(shift[1])
        continue
      }
      if(time<offset*1440+start){
        if(!open)detail='Opens '+(offset===0?'today':offset===1?'tomorrow':names[index])+' '+format(shift[0])
        break
      }
    }
  }
  const daily=days[0]&&days.every(d=>d&&d.join()===days[0].join())
  const hours=!automatic?'':daily?'Every day '+format(days[0][0])+ ' – ' +format(days[0][1])+(days[0][1]<days[0][0]?' (+1 day)':'') : days.map((d,i)=>names[i]+' '+(d?format(d[0])+ ' – ' +format(d[1])+(d[1]<d[0]?' (+1 day)':''):'closed')).join(' · ')
  return {accepting:open&&!paused,paused,minutes,hours,
    label:paused?'Orders paused':open?'Taking orders':'Kitchen closed',
    detail:paused?'Please check back soon':detail}
}

export async function readKitchen(db=database(),lock=false){
  const {rows:[row]}=await db.query("select value from settings where key='kitchen_availability'"+(lock?' for share':''))
  const data=JSON.parse(row.value)
  return {data,status:availability(data)}
}

export async function updateKitchen(req,res){
  if(!validKitchen(req.body))return res.sendStatus(400)
  const {revision,paused,minutes,automatic,days}=req.body
  const data={revision:revision+1,paused,minutes,automatic,days}
  const result=await database().query(
    "update settings set value=$1 where key='kitchen_availability' and (value::jsonb->>'revision')::bigint=$2",
    [JSON.stringify(data),revision])
  if(!result.rowCount)return res.sendStatus(409)
  res.json({data,status:availability(data)})
}
