import {renderPage} from './seo.mjs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

const rawBase = process.env.VITE_BASE || '/'
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/'
const prefix = base === '/' ? '' : base.slice(0, -1)

// Only active when building for a subpath (e.g. GitHub Pages /clutchkitchen/).
// Local dev and Vercel (base === '/') are completely untouched.
function subpathPlugin() {
  if (!prefix) return null
  const rewrite = (code, id) => {
    const clean = id.split('?')[0]
    if (clean.includes('node_modules')) return null
    if (!/\.(jsx?|css|html)$/.test(clean)) return null

    let out = code
    // Route and image asset attributes: href="/...", src="/...", url('/...'), url("/...")
    out = out.replace(
      /(href|src)=(["'])\/(?!\/|api\/|assets\/|src\/|clutchkitchen\/)/g,
      `$1=$2${prefix}/`
    )
    out = out.replace(
      /url\((["']?)\/(?!\/|assets\/|clutchkitchen\/)/g,
      `url($1${prefix}/`
    )
    // CSS attribute selectors like a[href="/menu"]
    out = out.replace(
      /href="\/(?!\/|clutchkitchen\/)/g,
      `href="${prefix}/`
    )
    // JS string literals for local images and routes (not /api/ or already prefixed)
    out = out.replace(
      /(['"])\/((?:[0-9a-zA-Z_-]+\.(?:jpg|png|svg|webp))|(?:policies|menu|catering|track|about|checkout|admin|architecture)(?:[/?#][^'"]*)?)\1/g,
      `$1${prefix}/$2$1`
    )
    // Dynamic gallery/package paths: '/'+id+'.jpg'
    out = out.replace(/'\/'\+([a-zA-Z0-9_]+)\+'\.jpg'/g, `'${prefix}/'+$1+'.jpg'`)
    // Exact root navigation calls: location.replace('/'), location.assign('/'), href: '/'
    out = out.replace(/location\.(replace|assign)\((['"])\/(['"])\)/g, `location.$1($2${prefix}/$3)`)
    // Normalize location.pathname checks in main.jsx and index.html
    if (clean.endsWith('main.jsx') || clean.endsWith('index.html')) {
      out = out.replace(
        /location\.pathname/g,
        `(location.pathname.replace(/^\\${prefix}(?=\\/|$)/,'')||'/')`
      )
      // Restore literal assignment inside CSS/HTML if any (none exist)
    }
    return out === code ? null : { code: out, map: null }
  }
  return {
    name: 'clutch-kitchen-subpath',
    enforce: 'pre',
    transform(code, id) {
      if (id.split('?')[0].endsWith('index.html')) return null
      return rewrite(code, id)
    },
    transformIndexHtml(html) {
      return rewrite(html, 'index.html')?.code ?? html
    }
  }
}

export default defineConfig({
  base,
  server: { proxy: { '/api': 'http://127.0.0.1:3001' } },
  plugins: [{
    name:'local-page-previews',apply:'serve',
    transformIndexHtml(html,ctx){
      const path=(ctx.originalUrl||ctx.path).split('?')[0].replace(/\/$/,'')||'/'
      return renderPage(html,path,'http://127.0.0.1:5173')
    }
  },subpathPlugin(), react(), tailwind()].filter(Boolean)
})
