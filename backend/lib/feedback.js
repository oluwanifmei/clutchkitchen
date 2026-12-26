import {database} from './db.js'
import {notifyOwner,newFeedbackMessage} from './notify.js'

export const FEEDBACK_TOPICS=['food','delivery','service','catering','website','other']

export function warmFeedbackReply(rating,name){
  const first=String(name||'friend').trim().split(/\s+/)[0]||'friend'
  if(first==='Guest'){
    return [
      '',
      'I’m sorry we missed the mark. Your feedback is with the kitchen. Thank you for telling us.',
      'Thanks for being honest. We’re sorry it wasn’t quite right. Your feedback is with the kitchen.',
      'Thanks for taking a moment to tell us! We’ll keep working on that next bite. ❤️',
      'So glad you enjoyed it! Thanks for showing the kitchen some love. ❤️',
      'Perfect! 🤩 You’ve made our day. Thank you for choosing Clutch Kitchen!'
    ][rating]
  }
  if(rating<=2){
    return `Thank you for being honest with us, ${first}. We’re really sorry we fell short this time — we’ve shared your note with the kitchen so we can look into it and make it right.`
  }
  if(rating===3){
    return `Appreciate your honest feedback, ${first}! Every suggestion helps us sharpen our kitchen and make your next bite even better.`
  }
  if(rating===4){
    return `Thank you so much, ${first}! Really glad you enjoyed it — tell us anytime how we can turn your next order into a full 5/5.`
  }
  return `You just made our whole kitchen smile, ${first}! Thank you for the love — we can’t wait to cook for you again.`
}

export async function listApprovedReviews(req,res){
  const {rows}=await database().query(
    `select id, customer_name, rating, topic, message, owner_reply, created_at
     from feedback
     where is_approved=true
     order by created_at desc
     limit 12`
  )
  res.set('Cache-Control','no-store').json({reviews:rows})
}

export async function submitFeedback(req,res){
  const {name,rating,topic='food',message,order_reference}=req.body||{}
  const cleanName=typeof name==='string'?name.trim():''
  const cleanMsg=typeof message==='string'?message.trim():''
  const cleanTopic=typeof topic==='string'?topic.trim().toLowerCase():'food'
  const cleanRef=typeof order_reference==='string'&&order_reference.trim()?order_reference.trim().slice(0,60):null
  const score=Number(rating)

  if(!cleanName||cleanName.length>80)return res.status(400).json({error:'Please tell us your name (up to 80 characters).'})
  if(!Number.isInteger(score)||score<1||score>5)return res.status(400).json({error:'Please pick a rating from 1 to 5.'})
  if(!FEEDBACK_TOPICS.includes(cleanTopic))return res.status(400).json({error:'Please choose a valid feedback topic.'})
  if(cleanMsg.length<2||cleanMsg.length>1000)return res.status(400).json({error:'Please write a short note (at least 2 characters, up to 1000).'})

  const {rows:[saved]}=await database().query(
    `insert into feedback(customer_name, order_reference, rating, topic, message)
     values($1,$2,$3,$4,$5)
     returning id, rating, topic, created_at`,
    [cleanName,cleanRef,score,cleanTopic,cleanMsg]
  )

  // Soft-notify owner (never fails the customer's submission if email isn't configured yet)
  notifyOwner(
    `New ${score}/5 feedback from ${cleanName} — Clutch Kitchen`,
    newFeedbackMessage({customerName:cleanName,rating:score,topic:cleanTopic,message:cleanMsg,orderReference:cleanRef})
  ).catch(()=>{})

  res.status(201).json({
    saved:true,
    id:saved.id,
    reply:warmFeedbackReply(score,cleanName)
  })
}
