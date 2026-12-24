import {database} from './db.js'
import {ready,readBankDetails} from './payments.js'

// One database snapshot keeps names, prices, package visibility and contact details consistent.
export async function storefront(req,res){
  const [{rows:[snapshot]},bank]=await Promise.all([
    database().query(`
      select
        coalesce((select json_agg(p order by p.id) from (
          select p.id,p.name,p.description,p.image_url,p.is_featured,p.options,p.price,c.name category
          from products p left join categories c on c.id=p.category_id where p.is_available
        ) p),'[]') products,
        coalesce((select json_agg(k order by k.id) from (
          select id,name,description,guests_min from catering_packages where is_active
        ) k),'[]') packages,
        coalesce((select json_object_agg(key,value) from settings where key in
          ('public_phone','public_whatsapp','public_email','opening_hours','service_areas','location','story')),'{}') profile
    `),
    readBankDetails().catch(()=>({ready:false}))
  ])
  res.set('Cache-Control','no-store').json({...snapshot,test:ready(),bankReady:bank.ready})
}
