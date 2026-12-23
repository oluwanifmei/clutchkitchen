import {database} from './lib/db.js'
try {
  if(!process.env.DATABASE_URL) console.log('DATABASE_URL is not set')
  const db=database()
  await db.query('select 1')
  console.log('Connected to Supabase PostgreSQL')
  const {rows}=await db.query("select tablename from pg_tables where schemaname='public'")
  const required='categories products customers orders order_items catering_packages catering_requests admins settings'.split(' ')
  const missing=required.filter(name=>!rows.some(r=>r.tablename===name))
  if(missing.length){console.log('Missing tables:',missing.join(', '));process.exitCode=1}
  else console.log('All nine tables present')
} catch(error){
  console.error('Database check failed:',error.code||'check pooler configuration')
  process.exitCode=1
}
