import { Pool, types } from 'pg';

// DATE columns (review days) stay 'YYYY-MM-DD' strings; as JS Dates they would shift a day west of UTC
types.setTypeParser(types.builtins.DATE, (value) => value);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

export const query = (text: string, params?: any[]) => pool.query(text, params);
export default { pool, query };
