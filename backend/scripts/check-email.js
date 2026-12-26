import {gmailTransport,storefrontLink} from '../lib/notify.js'

try{
  await gmailTransport().verify()
  console.log('Gmail authentication verified. No email sent.')
}catch(error){
  process.exitCode=1
  console.error(error.message==='Missing Gmail configuration'?'Set GMAIL_USER and a Google app password in backend/.env.local.':'Gmail verification failed. Check the app password and SMTP access.')
}
if(!storefrontLink('/reset-password')){
  console.error('Recovery also needs an HTTPS FRONTEND_URL.')
  process.exitCode=1
}
