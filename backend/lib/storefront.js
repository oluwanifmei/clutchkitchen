import {rates} from './delivery.js'
import {stories} from './stories.js'
import {listOffers} from './offers.js'
import {availability} from './kitchen.js'
import {database} from './db.js'
import {ready,readBankDetails} from './payments.js'

// One database snapshot keeps names, prices, package visibility and contact details consistent.
export async function storefront(req,res){
  const [{rows:[snapshot]},bank,reviewsRes,fees,activeStories,offers]=await Promise.all([
    database().query(`
      select
        (select value::jsonb from settings where key='kitchen_availability') kitchen,
        coalesce((select json_agg(p order by p.id) from (
          select p.id,p.name,p.description,p.image_url,p.is_featured,p.options,p.price,c.name category
          from products p left join categories c on c.id=p.category_id where p.is_available
        ) p),'[]') products,
        coalesce((select json_agg(k order by k.id) from (
          select id,name,description,guests_min,guests_max,price from catering_packages where is_active
        ) k),'[]') packages,
        coalesce((select json_object_agg(key,value) from settings where key in
          ('public_phone','public_whatsapp','public_email','opening_hours','service_areas','location','story')),'{}') profile
    `),
    readBankDetails().catch(()=>({ready:false})),
    database().query(`select id,customer_name,rating,topic,message,owner_reply,created_at
      from feedback where is_approved=true order by created_at desc limit 6`).catch(()=>({rows:[]})),
    rates(), stories(), listOffers()
  ])
  snapshot.fees=fees
  snapshot.profile.service_areas=Object.keys(snapshot.fees).join(', ')
  snapshot.stories=activeStories
  snapshot.offers=offers
  snapshot.kitchen=availability(snapshot.kitchen)
  if(snapshot.kitchen.hours)snapshot.profile.opening_hours=snapshot.kitchen.hours
  res.set('Cache-Control','no-store').json({...snapshot,reviews:reviewsRes.rows||[],test:ready(),bankReady:bank.ready,uploadsReady:true})
}
