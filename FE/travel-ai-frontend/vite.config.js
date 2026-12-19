import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function isPortOpen(host, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    socket.setTimeout(400)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => {
      socket.destroy()
      resolve(false)
    })
    socket.connect(port, host)
  })
}

function resolvePhpExecutable() {
  const exeName = process.platform === 'win32' ? 'php.exe' : 'php'
  const pathEntries = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
  for (const entry of pathEntries) {
    const candidate = path.join(entry, exeName)
    if (fs.existsSync(candidate)) return candidate
  }

  if (process.platform === 'win32') {
    const laragonPhpDir = 'C:\\laragon\\bin\\php'
    if (fs.existsSync(laragonPhpDir)) {
      const dirs = fs.readdirSync(laragonPhpDir).sort().reverse()
      for (const dir of dirs) {
        const candidate = path.join(laragonPhpDir, dir, 'php.exe')
        if (fs.existsSync(candidate)) return candidate
      }
    }
  }

  return 'php'
}

function autoStartLaravelPlugin(proxyTarget) {
  let backendProc = null

  const stopBackend = () => {
    if (!backendProc || backendProc.killed) return
    const pid = backendProc.pid
    backendProc = null
    if (!pid) return

    if (process.platform === 'win32') {
      spawn('taskkill.exe', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      })
    } else {
      try {
        process.kill(pid, 'SIGTERM')
      } catch {
        // ignore
      }
    }
  }

  return {
    name: 'auto-start-laravel-backend',
    apply: 'serve',
    async configureServer(server) {
      let targetUrl
      try {
        targetUrl = new URL(proxyTarget)
      } catch {
        return
      }

      const host = targetUrl.hostname === 'localhost' ? '127.0.0.1' : targetUrl.hostname
      const port = Number(targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80))
      if (!['127.0.0.1', 'localhost'].includes(targetUrl.hostname)) return

      if (await isPortOpen(host, port)) return

      const backendDir = path.resolve(__dirname, '../../BE/travel-ai-backend')
      if (!fs.existsSync(path.join(backendDir, 'artisan'))) return

      const phpExe = resolvePhpExecutable()
      console.log(`[vite] Backend ${host}:${port} belum aktif. Menjalankan Laravel backend otomatis...`)

      backendProc = spawn(
        phpExe,
        ['artisan', 'serve', `--host=${host}`, `--port=${port}`],
        {
          cwd: backendDir,
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        }
      )

      backendProc.stderr?.on('data', (chunk) => {
        const msg = chunk.toString().trim()
        if (msg) console.error(`[laravel] ${msg}`)
      })

      backendProc.once('exit', (code) => {
        if (backendProc && code && code !== 0) {
          console.error(`[laravel] Server berhenti dengan kode ${code}.`)
        }
        backendProc = null
      })

      server.httpServer?.once('close', stopBackend)
      process.once('exit', stopBackend)

      const deadline = Date.now() + 8000
      while (Date.now() < deadline && backendProc) {
        if (await isPortOpen(host, port)) {
          console.log(`[vite] Laravel backend siap di http://${host}:${port}`)
          return
        }
        await new Promise((r) => setTimeout(r, 250))
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://127.0.0.1:8000'

  const proxy = {
    '/api': {
      target: proxyTarget,
      changeOrigin: true,
    },
    '/sanctum': {
      target: proxyTarget,
      changeOrigin: true,
    },
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      autoStartLaravelPlugin(proxyTarget),
    ],
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      allowedHosts: true,
      proxy,
    },
    preview: {
      host: true,
      port: 4173,
      strictPort: true,
      allowedHosts: true,
      proxy,
    },
  }
})
