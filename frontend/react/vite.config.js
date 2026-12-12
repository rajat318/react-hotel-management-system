import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const projectPath = '/react-hotel-management-system'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? projectPath + '/frontend/react/dist/' : '/',
  plugins: [react()],
  server: {
    proxy: {
      [projectPath]: {
        target: 'http://localhost',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
}))