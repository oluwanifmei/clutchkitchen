import {readdirSync,readFileSync} from 'node:fs'
import {brotliCompressSync,constants,gzipSync} from 'node:zlib'

// Compress only public, fingerprinted build files once per startup.
export function compressedAssets(dir){
  const files=new Map()
  for(const name of readdirSync(dir)){
    if(!/\.(js|css)$/.test(name))continue
    const source=readFileSync(dir+'/'+name)
    files.set('/'+name,{
      br:brotliCompressSync(source,{params:{[constants.BROTLI_PARAM_QUALITY]:5}}),
      gzip:gzipSync(source)
    })
  }
  return (req,res,next)=>{
    const file=files.get(req.path)
    if(!file||!['HEAD','GET'].includes(req.method))return next()
    res.vary('Accept-Encoding')
    if(!req.headers['accept-encoding'])return next()
    const format=req.acceptsEncodings('br','gzip','identity')
    if(format==='identity'||!format)return next()
    res.set('Cache-Control','public, max-age=31536000, immutable')
      .set('Content-Encoding',format).type(req.path.endsWith('.js')?'js':'css').send(file[format])
  }
}
