import {endpoint} from '../lib/http.js'

export default endpoint(async db=>{
  await db.query('select id from public.products limit 1')
  return {ok:true}
})
