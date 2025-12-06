import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  plugins: [tailwindcss(), sveltekit()],
  server: {
    fs: {
      allow: [
        '.', // allow project root
        path.resolve('.yarn') // allow Yarn PnP virtual files
      ]
    }
  }
});
