// `npm run dev:local`: the app with a built-in Postgres (PGlite) stored in webapp/.localdb.
// No database install, password, or DATABASE_URL needed. Local development only.
import path from 'node:path';

const PG_PORT = 54320; // not 5432, so it never collides with a real Postgres
const root = path.resolve(__dirname, '..');

async function main() {
  // Set before .env loads (dotenvx won't override it) and before db.ts reads it
  process.env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${PG_PORT}/postgres`;
  await import('@dotenvx/dotenvx/config');
  // Dev-only fallbacks so a fresh checkout runs without a .env at all
  process.env.JWT_ACCESS_SECRET ||= 'local-dev-access-secret';
  process.env.JWT_REFRESH_SECRET ||= 'local-dev-refresh-secret';
  process.env.ENCRYPTION_KEY ||= '0'.repeat(64);

  const { PGlite } = await import('@electric-sql/pglite');
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');
  const pg = await PGlite.create(path.join(root, '.localdb'));
  const socket = new PGLiteSocketServer({ db: pg, port: PG_PORT, host: '127.0.0.1' });
  await socket.start();

  const shutdown = async () => {
    await socket.stop().catch(() => {});
    await pg.close().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  const { default: runner } = await import('node-pg-migrate');
  const applied = await runner({
    databaseUrl: process.env.DATABASE_URL,
    dir: path.join(root, 'migrations'),
    direction: 'up',
    migrationsTable: 'pgmigrations',
    checkOrder: false,
    log: () => {},
  });
  console.log(`Local database ready (webapp/.localdb)${applied.length ? `, applied ${applied.length} migrations` : ''}.`);

  const { default: db } = await import('./lib/db');
  (db.pool as any).options.max = 1; // PGlite serves one connection at a time

  await import('./index');
}

main().catch((e) => {
  console.error('Could not start the local database:', e);
  process.exit(1);
});
