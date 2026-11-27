import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';

// The store build (`npm run build`) only reaches leetcode.com and the live site; `build:local` keeps localhost
const withoutLocalhost = (m: typeof manifest) => {
  const live = (urls: string[]) => urls.filter((u) => !u.startsWith('http://localhost'));
  return { ...m, host_permissions: live(m.host_permissions), content_scripts: m.content_scripts.map((c) => ({ ...c, matches: live(c.matches) })) };
};

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    crx({ manifest: mode === 'production' ? withoutLocalhost(manifest) : manifest }),
  ],
  build: {
    minify: false,
  },
}));
