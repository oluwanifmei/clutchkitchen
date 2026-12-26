export const reactions=[
  [1,'😕','Could be better'],
  [2,'🙂','Fair'],
  [3,'😊','Good'],
  [4,'😍','Very good'],
  [5,'🤩','Perfect!']
]

export const thankYou='Thank you for choosing us! ❤️ We hope you enjoyed every bite.'
export const tasteQuestion='How did it taste? 👀'
export function followUp(score,topic='food'){
  if(topic!=='food')return score<=2?'I’m sorry we fell short. What happened?':'What would you like the team to know?'
  return [
    'Was it the flavour, the spice, or something else?',
    'I’m sorry it missed the mark. What should we change next time?',
    'Thanks for being honest. What would have made it tastier?',
    'What did you like, and what could we do a little better?',
    'So glad you enjoyed it! Which flavour stood out?',
    'You’ve made our day! 😍 What should we keep doing just like that?'
  ][score]
}

export function TastePicker({rating,onChoose,disabled=false}){
  return <div className="taste-grid" role="group" aria-label="Choose your reaction">
    {reactions.map(([n,emoji,label])=><button type="button" key={n} disabled={disabled}
      aria-label={label} aria-pressed={rating===n} onClick={()=>onChoose(n)}>
      <span aria-hidden="true">{emoji}</span>{label}
    </button>)}
  </div>
}

export function orderAnswer(order,location){
  const pickup=order.type==='pickup'
  const next=pickup?'Look for “Ready for pickup” on the tracking page before you head over.':'You’ll see an update here when it’s on the way.'
  if(order.status==='cancelled')return 'This order was cancelled. Please don’t send another payment. Check the tracking page for the details.'
  if(order.payment_status==='rejected')return 'The kitchen couldn’t verify your receipt. Check the note on your tracking page before sending a new one.'
  if(order.status==='received')return order.payment_status==='proof_uploaded'
    ?'Your receipt is in. The kitchen still needs to confirm the transfer before cooking starts.'
    :'Payment hasn’t been confirmed yet. If you’ve already paid, check your receipt on this page before sending anything else.'
  if(order.status==='confirmed')return 'Payment confirmed! Your order is in the kitchen queue. '+next
  if(order.status==='preparing')return 'It’s in progress 😊 '+next
  if(order.status==='ready_for_pickup')return 'Yes, it’s ready! 😊 '+(location?'Pick it up at '+location+'. ':'')+'Please have your order reference handy.'
  if(order.status==='out_for_delivery')return 'Your food is on the way! 🛵 For a delivery update, contact the kitchen with your order reference.'
  return 'I can’t confirm the timing right now. Please check your tracking page.'
}
