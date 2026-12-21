import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-firebase-firestore', test: /[\\/]node_modules[\\/]@firebase[\\/]firestore[\\/]/ },
            { name: 'vendor-firebase-auth', test: /[\\/]node_modules[\\/]@firebase[\\/]auth[\\/]/ },
            { name: 'vendor-firebase', test: /[\\/]node_modules[\\/](@firebase|firebase)[\\/]/ },
            { name: 'vendor', test: /[\\/]node_modules[\\/]/ },
          ],
        },
      },
    },
  },
})
