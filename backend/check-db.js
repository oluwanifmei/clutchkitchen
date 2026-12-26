import {database} from './lib/db.js'

const required='categories products customers orders order_items catering_packages catering_requests admins settings account_sessions customer_accounts customer_favourites delivery_addresses feedback kitchen_images kitchen_offers kitchen_stories ck_media_access ck_media_cleanup'.split(' ')
try{
  const db=database()
  const {rows}=await db.query(`select relname,relrowsecurity from pg_class
    where relnamespace='public'::regnamespace and relkind='r'`)
  const issues=required.filter(name=>!rows.some(r=>r.relname===name&&r.relrowsecurity))
  if(issues.length)throw Error('Missing table or RLS disabled on '+issues.join(', '))
  const {rows:[role]}=await db.query('select current_user as name,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole from pg_roles where rolname=current_user')
  if(role.name!=='ck_backend'||role.rolsuper||role.rolbypassrls||role.rolcreatedb||role.rolcreaterole)throw Error('Unexpected database role')
  await db.query('select checkout_key,checkout_payload from orders limit 0')
  console.log('Connected as restricted backend role. All '+required.length+' tables have RLS. Checkout retry columns present.')
}catch(error){
  console.error('Database check failed:',error.code||(!error.stack?.includes('node_modules')?error.message:'check pooler configuration'))
  process.exitCode=1
}
