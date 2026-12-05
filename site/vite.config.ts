import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

// The checker on the page is the CLI's own code (../src). Its imports of compromise and zod
// resolve from this package, so the site builds on its own (Drydock's rootDir is site/).
export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: { dedupe: ['compromise', 'zod'] },
  server: { fs: { allow: ['..'] } },
});
