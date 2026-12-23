import {endpoint} from '../lib/http.js'

export default endpoint(async db=>{
  const result=await db.query(`
    select p.id,p.name,p.description,p.price,p.image_url,p.is_featured,
           p.category_id,c.name as category
    from public.products p
    left join public.categories c on c.id=p.category_id
    where p.is_available
    order by c.sort_order, p.name, p.id
  `)
  return {products:result.rows}
})
