import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      // nextstepjs references Next.js navigation internally; mock it for Vite.
      'next/navigation': path.resolve(__dirname, './src/mocks/next-navigation.ts'),
    },
  },
  ssr: {
    noExternal: ['nextstepjs', 'motion'],
  },
})
