import {emailConfigured,storefrontLink,sendEmail} from '../lib/notify.js'

if(!process.env.FRONTEND_URL&&process.env.SERVE_STOREFRONT==='true')process.env.FRONTEND_URL=process.env.RENDER_EXTERNAL_URL||''
if(!emailConfigured()||!process.env.RESEND_API_KEY.startsWith('re_')||!storefrontLink('/reset-password')){
  console.error('Set RESEND_API_KEY, EMAIL_FROM (verified domain address) and the HTTPS site URL before sending.')
  process.exitCode=1
}else if(process.argv.includes('--sandbox')){
  const result=await sendEmail({to:'delivered@resend.dev',subject:'Clutch Kitchen delivery check',text:'Simulated delivery check. No customer data.'})
  console.log(result.sent?'Resend accepted the test address. Real inbox delivery remains unverified.':'Resend rejected the test or could not be reached.')
  if(!result.sent)process.exitCode=1
}else console.log('Resend settings present. No request sent. Use --sandbox to check acceptance at the Resend test address.')
