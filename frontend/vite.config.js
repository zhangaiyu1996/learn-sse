import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

function sseProxyPlugin() {
  return {
    name: 'sse-proxy',
    configureServer(server) {
      server.middlewares.use('/sse-proxy', async (req, res) => {
        const url = new URL(req.url, 'http://localhost')
        const target = url.searchParams.get('target')
        if (!target) {
          res.statusCode = 400
          res.end('Missing target parameter')
          return
        }

        try {
          const targetUrl = new URL(target)
          const resp = await fetch(targetUrl, {
            method: 'GET',
            headers: {
              Accept: 'text/event-stream',
              'Cache-Control': 'no-cache',
            },
          })

          res.writeHead(resp.status, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
            'Access-Control-Allow-Origin': '*',
          })

          const reader = resp.body.getReader()
          const pump = async () => {
            try {
              while (true) {
                const { done, value } = await reader.read()
                if (done) break
                res.write(value)
              }
            } catch {
              // client disconnected
            } finally {
              res.end()
            }
          }
          pump()

          req.on('close', () => {
            reader.cancel()
          })
        } catch (e) {
          res.statusCode = 502
          res.end(`Proxy error: ${e.message}`)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), sseProxyPlugin()],
})
