import {database} from './db.js'

export function endpoint(read){
  return async (req,res)=>{
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','no-store')
    const send=(status,data)=>{
      res.statusCode=status
      res.end(JSON.stringify(data))
    }
    if(req.method!=='GET'){
      res.setHeader('Allow','GET')
      return send(405,{error:'GET required'})
    }
    try {send(200,await read(database()))}
    catch {send(503,{error:'Database unavailable'})}
  }
}
