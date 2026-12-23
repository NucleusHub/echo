import { defineConfig, mergeConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import tailwindcss from '@tailwindcss/vite'
import svgLoader from 'vite-svg-loader'
import { shared, svg } from './core/vite.js'

export default defineConfig(({ mode }) => mergeConfig(shared(import.meta.url), {
  base: '/echo/',
  plugins: [vue(), mode !== 'production' && vueDevTools(), tailwindcss(), svgLoader(svg)].filter(Boolean),
  server: {
    port: 5179,
    // Don't follow the client/apps symlink (ELOOP); of other apps only their echo/ parts are used.
    watch: { followSymlinks: false, ignored: [/\/(app|client)\/apps\/[^/]+\/(?!echo(\/|$))/] },
    proxy: {
      '/api/echo': {
        target: process.env.API_TARGET || 'http://localhost:3006',
        changeOrigin: true,
        ws: true,
      },
      '/api/pulse': {
        target: process.env.PULSE_TARGET || 'http://localhost:3004',
        changeOrigin: true,
      },
      '/api/prism': {
        target: process.env.PRISM_TARGET || 'http://localhost:3011',
        changeOrigin: true,
      },
    },
  },
}))
