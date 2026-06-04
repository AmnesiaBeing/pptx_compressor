import { defineConfig } from 'vite';
import path from 'path';
import { copyFileSync, mkdirSync, existsSync } from 'fs';
import { readFileSync } from 'fs';

const packageJson = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8'));

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
  test: {
    globals: true,
    environment: 'jsdom',
  },
  build: {
    assetsInclude: ['**/*.wasm'],
  },
  plugins: [
    {
      name: 'copy-ffmpeg',
      closeBundle() {
        const srcDir = path.resolve(__dirname, 'public/ffmpeg');
        const destDir = path.resolve(__dirname, 'dist/ffmpeg');
        
        if (existsSync(srcDir)) {
          if (!existsSync(destDir)) {
            mkdirSync(destDir, { recursive: true });
          }
          
          const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];
          files.forEach(file => {
            const src = path.join(srcDir, file);
            const dest = path.join(destDir, file);
            if (existsSync(src)) {
              copyFileSync(src, dest);
              console.log(`Copied ${file} to dist/ffmpeg/`);
            }
          });
        }
      },
    },
  ],
});
