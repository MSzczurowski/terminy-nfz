import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base ensures seamless deployment on any GitHub Pages repository URL
export default defineConfig({
  base: './',
  plugins: [react()],
});
