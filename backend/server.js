import {compressedAssets} from './lib/static-assets.js'
import {renderPage,sitemap} from '../frontend/seo.mjs'
import {fileURLToPath} from 'node:url'
import {existsSync,readFileSync} from 'node:fs'
import {cleanMedia} from './lib/media.js'
import {validateDeployment} from './lib/production.js'
import {storyMedia} from './lib/stories.js'
import {clutchie} from './lib/clutchie.js'
import {storefront} from './lib/storefront.js'
import accounts from './lib/accounts.js'
import admin,{catering,profile} from './lib/admin.js'
import {rateLimit} from 'express-rate-limit'
import express from 'express'
import cors from 'cors'
import {createServer} from 'node:http'
import products from './api/products.js'
import health from './api/health.js'
import {quote,initialize,webhook,ready,orderStatus,createTransferOrder,submitProof,uploadProofImage,readBankDetails} from './lib/payments.js'
import {startExpiryScheduler} from './lib/expiry.js'
import {listApprovedReviews,submitFeedback} from './lib/feedback.js'
import {menuImage} from './lib/images.js'

if(process.env.RENDER&&process.env.SERVE_STOREFRONT==='true'&&!process.env.FRONTEND_URL){
  process.env.FRONTEND_URL=process.env.RENDER_EXTERNAL_URL||''
}
const app=express()
// Only Render's immediate ingress is trusted. Ignore earlier forwarded entries.
if(process.env.RENDER==='true')app.set('trust proxy',1)
const writes=rateLimit({windowMs:60000,limit:15})
const largeJson=express.json({limit:'6mb'})
app.disable('x-powered-by')
if(process.env.SERVE_STOREFRONT==='true'){
  const dist=fileURLToPath(new URL('../frontend/dist/',import.meta.url))
  const index=dist+'index.html'
  if(!existsSync(index))throw Error('Build frontend/dist before starting the storefront')
  app.use((req,res,next)=>{
    res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'})
    next()
  })
  const origin=new URL(process.env.FRONTEND_URL||'http://127.0.0.1:3001').origin
  const template=readFileSync(index,'utf8').replace('<html lang="en">','<html lang="en" data-combined>')
  app.get('/robots.txt',(req,res)=>res.type('text').send('User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n'))
  app.get('/sitemap.xml',(req,res)=>res.type('xml').send(sitemap(origin)))
  app.get('/index.html',(req,res)=>res.redirect(301,'/'))
  app.use((req,res,next)=>{
    if(req.path.startsWith('/api/'))res.set('X-Robots-Tag','noindex')
    next()
  })
  app.use('/assets',compressedAssets(dist+'assets'),express.static(dist+'assets',{immutable:true,maxAge:'1y'}))
  app.use(express.static(dist,{index:false,redirect:false}))
  app.get(['/','/menu','/checkout','/about','/track','/admin','/orders','/catering','/reset-password','/policies'],(req,res)=>{
    const path=req.path.toLowerCase().replace(/\/$/,'')||'/'
    res.set('Cache-Control','no-cache').send(renderPage(template,path,origin))
  })
}
app.use((req,res,next)=>{
  res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"})
  next()
})
app.use(cors({origin:process.env.FRONTEND_URL||'http://127.0.0.1:5173',credentials:true}))
app.post('/api/payments/webhook',express.raw({type:'application/json'}),webhook)
app.post('/api/orders/:reference/proof-upload',writes,largeJson,uploadProofImage)
app.use('/api/admin/upload',largeJson)
app.use(express.json({limit:'24kb'}))
app.use('/api/account',accounts)
app.use('/api/admin',admin)
app.get('/api/stories/:id',storyMedia)
app.get('/api/profile',profile)
app.get('/api/storefront',storefront)
app.get('/api/uploads/config',(_,res)=>res.json({ready:Boolean(process.env.DATABASE_URL)}))
app.get('/api/menu-images/:id',menuImage)
app.post('/api/catering-requests',writes,catering)
app.get('/api/reviews',listApprovedReviews)
app.post('/api/clutchie',rateLimit({windowMs:60000,limit:10}),rateLimit({windowMs:86400000,limit:95,keyGenerator:()=> 'shared'}),clutchie)
app.post('/api/feedback',writes,submitFeedback)
app.get('/api/payments/config',async(_,res)=>{
  const bank=await readBankDetails().catch(()=>({ready:false}))
  res.json({test:ready(),bankReady:bank.ready})
})
app.post('/api/quote',rateLimit({windowMs:60000,limit:80}),quote)
app.post('/api/orders',writes,createTransferOrder)
app.post('/api/orders/:reference/proof',writes,submitProof)
app.post('/api/payments/initialize',writes,initialize)
app.get('/api/orders/:reference',orderStatus)

async function catalog(path){
  const response=await fetch(process.env.SUPABASE_URL+'/rest/v1/'+path,{
    headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY},signal:AbortSignal.timeout(8000)})
  if(!response.ok)throw Error('Catalog unavailable')
  return response.json()
}
app.all('/api/health',health)
app.all('/api/products',async(req,res)=>{
  if(!process.env.SUPABASE_URL||req.method!=='GET')return products(req,res)
  const rows=await catalog('products?select=id,name,price,image_url,description,is_featured,options,categories(name)&is_available=eq.true&order=id')
  res.json({products:rows.map(({categories,...p})=>({...p,category:categories?.name}))})
})
app.get('/api/catering-packages',async(req,res)=>res.json(await catalog('catering_packages?select=*&is_active=eq.true&order=id')))
app.use((err,req,res,next)=>res.status([400,413,415].includes(err.status)?err.status:503).json({error:'Request unavailable'}))
export const server=createServer(app)
if(process.argv[1]===import.meta.filename){
  validateDeployment()
  server.listen(process.env.PORT||3001,process.env.RENDER?'0.0.0.0':'127.0.0.1')
  if(process.env.DATABASE_URL){
    startExpiryScheduler()
    setInterval(()=>cleanMedia().catch(()=>console.warn('Storage cleanup delayed')),300000).unref()
  }
}


