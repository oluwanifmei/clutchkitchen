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
    env: { ...process.env, ...(folder === 'backend' ? { PORT: '3001', RENDER: '' } : {}) },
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

async function existingService(port, kind) {
  try {
    const url = kind === 'api'
      ? `http://${host}:${port}/api/storefront`
      : `http://${host}:${port}/src/ChatWidget.jsx`
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) })
    if (!response.ok) return false
    if (kind === 'api') {
      const data = await response.json()
      return Array.isArray(data.products) && Array.isArray(data.packages) && Boolean(data.profile)
    }
    return (await response.text()).includes('ck-chat-launcher')
  } catch {
    return false
  }
}

function portStatus(port, kind) {
  return new Promise((resolve, reject) => {
    const socket = net.createServer()
    socket.once('error', err => {
      if (err.code !== 'EADDRINUSE') return reject(err)
      existingService(port, kind).then(ready => resolve(ready ? 'running' : 'occupied'), reject)
    })
    socket.listen(port, host, () => socket.close(() => resolve('free')))
  })
}

async function main() {
  const apiStatus = await portStatus(3001, 'api')
  if (apiStatus === 'occupied') throw new Error('Port 3001 is busy with an unrecognized API.')
  const webPorts = [5173, 5174, 5175, 5176]
  let frontendPort
  let frontendStatus
  for (const port of webPorts) {
    const status = await portStatus(port, 'frontend')
    if (status !== 'occupied') {
      frontendPort = port
      frontendStatus = status
      break
    }
  }
  if (!frontendPort) throw new Error('Ports 5173–5176 are busy with other apps.')

  if (apiStatus === 'free') {
    launch('backend', ['--env-file-if-exists=.env.local', 'server.js'])
    let apiReady = false
    for (let i = 0; i < 40 && !stopping; i++) {
      try {
        const result = await fetch(`http://${host}:3001/api/storefront`, { signal: AbortSignal.timeout(5000) })
        const data = result.ok ? await result.json() : null
        if (Array.isArray(data?.products) && Array.isArray(data?.packages) && data.profile) {
          apiReady = true
          break
        }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    if (!apiReady) throw new Error('Backend did not become ready. Check backend/.env.local and the API logs.')
  }
  if (frontendStatus === 'free') launch('frontend', ['node_modules/vite/bin/vite.js', '--host', host, '--port', String(frontendPort), '--strictPort'])

  for (let i = 0; i < 40 && !stopping; i++) {
    try {
      const result = await fetch(`http://${host}:${frontendPort}/api/storefront`, { signal: AbortSignal.timeout(5000) })
      const data = result.ok ? await result.json() : null
      if (Array.isArray(data?.products)) {
        console.log('\nClutch Kitchen is ready.')
        console.log(`Customer site   http://${host}:${frontendPort}/`)
        console.log(`Owner orders    http://${host}:${frontendPort}/admin#orders`)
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
