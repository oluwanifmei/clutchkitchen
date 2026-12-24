const { spawn } = require('node:child_process')
const path = require('node:path')
const net = require('node:net')

const root = path.resolve(__dirname, '..')
const host = '127.0.0.1'
const children = []
let stopping = false
const officialMenu = [
  'Risky Burger — Small Bread (¼)',
  'Risky Burger — Medium Bread (⅓)',
  'Risky Burger — Big Bread (½)',
  'Shawarma — No Sausage',
  'Shawarma — 1 Sausage',
  'Shawarma — 2 Sausages',
  'Shawarma — Extra Filling',
  'Noodles — 1 Pack',
  'Noodles — 2 Packs + 1 Egg',
  'Single Egg',
  'Zobo — Small',
  'Zobo — Big'
]

function stop(code) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const child of children) {
    if (child.exitCode === null) child.kill()
  }
}

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

function launch(folder, args) {
  const child = spawn(process.execPath, args, {
    cwd: path.join(root, folder),
    env: { ...process.env, PORT: '3001', RENDER: '' },
    stdio: 'inherit'
  })
  children.push(child)
  child.on('error', err => {
    console.error(err.message)
    stop(1)
  })
  child.on('exit', code => {
    if (!stopping) stop(code ?? 1)
  })
}

function available(port) {
  return new Promise((resolve, reject) => {
    const socket = net.createServer()
    socket.once('error', async err => {
      if (err.code !== 'EADDRINUSE') return reject(err)
      try {
        const res = await fetch(`http://${host}:${port}${port === 3001 ? '/api/storefront' : '/'}`, {
          redirect: 'error',
          signal: AbortSignal.timeout(10000)
        })
        if (port === 3001) {
          const data = await res.json()
          if (Array.isArray(data.products) && Array.isArray(data.packages) && data.profile) return resolve(false)
        } else if ((await res.text()).includes('<title>Clutch Kitchen')) {
          return resolve(false)
        }
      } catch {}
      reject(new Error(`Port ${port} is busy and Clutch Kitchen could not be verified.`))
    })
    socket.listen(port, host, () => socket.close(() => resolve(true)))
  })
}

async function main() {
  const [api, web] = await Promise.all([available(3001), available(5173)])
  if (api) launch('backend', ['--env-file-if-exists=.env.local', 'server.js'])
  if (web) launch('frontend', ['node_modules/vite/bin/vite.js', '--host', host, '--port', '5173', '--strictPort'])

  for (let i = 0; i < 40 && !stopping; i++) {
    try {
      const result = await fetch(`http://${host}:5173/api/storefront`, { signal: AbortSignal.timeout(5000) })
      const data = result.ok ? await result.json() : null
      if (Array.isArray(data?.products)) {
        console.log('\nClutch Kitchen is ready.')
        console.log(`Customer site   http://${host}:5173/`)
        console.log(`Owner orders    http://${host}:5173/admin#orders`)
        console.log(`Backend health  http://${host}:3001/api/health`)
        const names = new Set(data.products.map(product => product.name))
        const missing = officialMenu.filter(name => !names.has(name))
        if (missing.length) {
          console.warn(`Official menu incomplete: ${missing.length} of 12 items are missing. Check backend/supabase/migrations/20261224010000_official_menu.sql.`)
        } else {
          console.log('Official menu   12 items loaded from the connected database.')
        }
        console.log(children.length ? 'Press Ctrl+C to stop servers started here.' : 'Both servers were already running.')
        return
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  if (!stopping) console.warn('Storefront not ready. Check the API logs and backend/.env.local.')
}

main().catch(error => {
  console.error(error.message)
  stop(1)
})
