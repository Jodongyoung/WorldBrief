import { rm } from 'node:fs/promises'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Windows의 Node 24는 한글 경로에서 fs.rmSync가 비정상 종료한다.
// Vite 기본 dist 비우기 대신 비동기 rm을 사용한다.
const cleanDist = {
  name: 'clean-dist',
  apply: 'build',
  buildStart: () => rm(new URL('./dist', import.meta.url), { recursive: true, force: true }),
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cleanDist],
  build: { emptyOutDir: false },
})
