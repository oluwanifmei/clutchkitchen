import {database} from './db.js'

/**
 * Marks overdue unpaid orders as expired/cancelled.
 * Intentionally skips orders where payment_status = 'proof_uploaded'
 * so customers who already marked "I have paid" are never cancelled
 * before the owner checks the bank app.
 */
export async function expireUnpaidOrders(client=database()){
  const {rows}=await client.query(
    `update orders
     set payment_status='expired',
         status='cancelled'
     where payment_status='awaiting_payment'
       and status='received'
       and payment_expires_at is not null
       and payment_expires_at <= now()
     returning order_number, provider`
  )
  return {expiredCount:rows.length,orders:rows}
}

export function startExpiryScheduler(intervalMs=5*60*1000){
  const run=()=>expireUnpaidOrders().catch(()=>{/* retry next interval */})
  const initial=setTimeout(run,15000)
  const timer=setInterval(run,intervalMs)
  initial.unref?.()
  timer.unref?.()
  return ()=>{clearTimeout(initial);clearInterval(timer)}
}
