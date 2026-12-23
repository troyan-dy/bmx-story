import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 850,
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'engine', test: /node_modules[\\/]three/ }] }
      }
    }
  }
})
