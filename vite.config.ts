import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { GET } from './api/places'
import type { Connect } from 'vite'

const places: Connect.NextHandleFunction = async (req, res, next) => {
  const url = new URL(req.url || '/', 'http://localhost')
  if (url.pathname !== '/api/places' || req.method !== 'GET') return next()
  const response = await GET(new Request(url))
  res.statusCode = response.status
  response.headers.forEach((value, key) => res.setHeader(key, value))
  res.end(await response.text())
}

export default defineConfig({
  plugins: [react(), {
    name: 'places',
    configureServer(server) { server.middlewares.use(places) },
    configurePreviewServer(server) { server.middlewares.use(places) },
  }],
})
