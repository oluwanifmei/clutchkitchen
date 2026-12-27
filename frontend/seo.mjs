export const pages = new Map([
  ['/', ['Clutch Kitchen | Shawarma, Burgers & Delivery in Ibadan',
    'Order shawarma, Risky Burgers, spicy Indomie and chilled zobo from Clutch Kitchen. Pick up in Agbowo near UI or choose delivery in Ibadan.']],
  ['/menu', ['Food Menu & Prices in Ibadan | Clutch Kitchen',
    'Browse shawarma, Risky Burgers, stir-fried spaghetti and Indomie. Choose extras, check prices and order for pickup or delivery in Ibadan.']],
  ['/catering', ['Event Catering in Ibadan | Clutch Kitchen',
    'Planning a party or office lunch in Ibadan? Compare catering packages, choose your guest count and request a quote for your event.']],
  ['/about', ['Contact Clutch Kitchen | Agbowo, Ibadan',
    'Find our pickup spot behind Mobil filling station in Agbowo, Ibadan. Get directions, call the kitchen or reach us on WhatsApp.']],
  ['/policies', ['Customer policies | Clutch Kitchen',
    'Check delivery fees, pickup instructions, cancellations, refunds, terms and how Clutch Kitchen handles your personal information.']]
])
const privatePages = new Map([
  ['/checkout','Checkout'], ['/admin','Administration'], ['/orders','Your orders'],
  ['/track','Order tracking'], ['/reset-password','Reset password']
])
const escape = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')

export function renderPage(html, path, origin) {
  const entry = pages.get(path)
  const [title,description] = entry || [(privatePages.get(path)||'Account')+' | Clutch Kitchen','']
  const tags = ['<title>'+escape(title)+'</title>']
  const meta = (key,value) => tags.push('<meta '+(key.startsWith('og:')?'property':'name')+'="'+key+'" content="'+escape(value)+'">')
  if (!entry || !origin.startsWith('https://')) meta('robots','noindex, nofollow')
  else meta('robots','max-image-preview:large')
  if (entry) {
    const url = origin+path
    const image = origin+'/clutch-share.jpg'
    tags.push('<link rel="canonical" href="'+escape(url)+'">')
    meta('description',description)
    meta('og:title',title)
    meta('og:description',description)
    meta('og:url',url)
    meta('og:site_name','Clutch Kitchen')
    meta('og:type','website')
    meta('og:locale','en_NG')
    meta('og:image',image)
    meta('og:image:type','image/jpeg')
    meta('og:image:width','1200')
    meta('og:image:height','630')
    meta('og:image:alt','Clutch Kitchen in Ibadan — Big bites. No dulling.')
    meta('twitter:card','summary_large_image')
    meta('twitter:title',title)
    meta('twitter:description',description)
    meta('twitter:image',image)
    if(path==='/'){
      const business = {
        '@context':'https://schema.org','@type':'Restaurant',name:'Clutch Kitchen',
        url,image,telephone:'+2347037654841',menu:origin+'/menu',
        address:{'@type':'PostalAddress',streetAddress:'MFM Complex, behind Mobil filling station, Agbowo',
          addressLocality:'Ibadan',addressRegion:'Oyo',addressCountry:'NG'},
        sameAs:['https://www.instagram.com/clutchkitchenng/','https://www.tiktok.com/@clutchkitchenng']
      }
      tags.push('<script type="application/ld+json">'+JSON.stringify(business).replaceAll('<','\\u003c')+'</script>')
    }
    const links = [...pages].map(([href,[label]])=>'<a href="'+href+'">'+escape(label.split(' | ')[0])+'</a>').join(' · ')
    html = html.replace('<div id="root"></div>','<noscript><h1>'+escape(title)+'</h1><p>'+escape(description)+'</p>'+links+'<p>Enable JavaScript to order or call <a href="tel:+2347037654841">07037654841</a>.</p></noscript><div id="root"></div>')
  }
  return html.replace(/<title>.*?<\/title>/,()=>tags.join('\n  ')).replace(/<meta name="robots" content="noindex">/,'')
}

export function sitemap(origin){
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
    [...pages.keys()].map(path=>'<url><loc>'+escape(origin+path)+'</loc></url>').join('\n')+'</urlset>'
}
