import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained index.html: no server or network is needed to play.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  server: { proxy: { '/socket.io': { target: 'http://localhost:3000', ws: true } } },
  test: { include: ['test/**/*.test.js'] },
});
