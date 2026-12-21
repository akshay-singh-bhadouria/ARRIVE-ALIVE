import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // Match the production rewrite and preserve the search query.
    proxy: {
      '^/api/places(?:[?]|$)': {
        target: 'https://photon.komoot.io',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/api\/places/, '/api/'),
      },
    },
  },
})
