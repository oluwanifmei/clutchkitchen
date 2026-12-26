export const production=(env=process.env)=>env.NODE_ENV==='production'||Boolean(env.RENDER)

export function validateDeployment(env=process.env){
  if(!production(env))return
  const required=['DATABASE_URL','JWT_SECRET','SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','FRONTEND_URL']
  for(const key of required)if(!env[key]?.trim())throw Error('Missing '+key)
  if(env.JWT_SECRET.length<32)throw Error('JWT_SECRET must contain at least 32 characters')
  for(const key of ['FRONTEND_URL','SUPABASE_URL']){
    const url=URL.parse(env[key])
    if(url?.protocol!=='https:'||url.origin!==env[key])throw Error(key+' must be an HTTPS origin without a trailing slash')
  }
  if(env.PAYSTACK_SECRET_KEY)throw Error('Only bank transfers are supported in production. Remove the test payment key.')
}
