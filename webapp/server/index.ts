// Must load first: db.ts and ai.ts read env vars at import time
import '@dotenvx/dotenvx/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import app from './app';

const root = path.resolve(__dirname, '..');

async function main() {
  const server = http.createServer(app);

  if (process.argv.includes('--dev')) {
    const { createServer } = await import('vite');
    // Hot reload rides on the app's own port, so two dev servers never fight over Vite's default port
    const vite = await createServer({ root, server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const dist = path.join(root, 'dist');
    app.use(express.static(dist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => console.log(`LeetCode Companion running on http://localhost:${port}`));
}

main();
