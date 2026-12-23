import pg from 'pg'

let pool
export function database(){
  if(pool) return pool
  if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL missing')
  const url=new URL(process.env.DATABASE_URL)
  if(!['postgres:', 'postgresql:'].includes(url.protocol) ||
     !url.hostname.endsWith('.pooler.supabase.com') || !url.password)
    throw new Error('Expected a Supabase pooler URI')
  // Keep TLS verification independent of URI parameters.
  pool=new pg.Pool({
    host:url.hostname, port:Number(url.port||5432),
    user:decodeURIComponent(url.username), password:decodeURIComponent(url.password),
    database:decodeURIComponent(url.pathname.slice(1))||'postgres',
    ssl:{rejectUnauthorized:true, ...(process.env.SUPABASE_CA_PEM?
      {ca:process.env.SUPABASE_CA_PEM.replaceAll('\\n','\n')}: {})},
    max:2, idleTimeoutMillis:10000, connectionTimeoutMillis:6000,
    query_timeout:8000, allowExitOnIdle:true
  })
  pool.on('error',()=>console.error('Idle PostgreSQL connection lost'))
  return pool
}
