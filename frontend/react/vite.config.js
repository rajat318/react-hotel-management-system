import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const projectPath = '/react-hotel-management-system'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? projectPath + '/' : '/',
  plugins: [react()],
  server: {
    proxy: {
      [projectPath + '/api/v1']: {
        target: 'http://localhost',
        changeOrigin: true,
      },
      [projectPath + '/frontend/uploads']: {
        target: 'http://localhost',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
}))
