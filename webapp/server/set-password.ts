// `npm run set-password`: give an account a new password, straight in the database DATABASE_URL points to.
// For a forgotten password, or an account made with GitHub sign-in that has none. Runs on your machine only.
//   npm run set-password                         lists the accounts and how many problems each has
//   npm run set-password -- you@example.com      sets that account's password (a GitHub username works too)
import '@dotenvx/dotenvx/config';
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import db from './lib/db';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator](); // keeps lines typed or pasted before the question is asked
let muted = false;
(rl as any)._writeToOutput = (s: string) => { if (!muted) process.stdout.write(s); }; // hides typed passwords
const ask = async (q: string, hide = false) => {
  process.stdout.write(q);
  muted = hide;
  const { value } = await lines.next();
  muted = false;
  if (hide) process.stdout.write('\n');
  return (value as string | undefined) ?? '';
};

async function main() {
  const who = process.argv[2]?.trim();
  if (!who) {
    const { rows } = await db.query(
      `SELECT u.email, u.github_username, u.password_hash IS NOT NULL AS has_password, COUNT(p.id)::int AS problems
       FROM users u LEFT JOIN problems p ON p.user_id = u.id GROUP BY u.id ORDER BY problems DESC, u.id`
    );
    console.table(rows);
    console.log('Next: npm run set-password -- <email or github_username>');
    return;
  }

  const { rows } = await db.query(
    'SELECT id, email FROM users WHERE lower(email) = lower($1) OR lower(github_username) = lower($1)',
    [who]
  );
  if (rows.length !== 1) {
    throw new Error(rows.length ? `${rows.length} accounts match "${who}". Use the exact email.` : `No account matches "${who}". Run npm run set-password to list them.`);
  }

  let email: string = rows[0].email;
  if (!email) {
    email = (await ask('This account has no email yet. Email to sign in with: ')).trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('That doesn’t look like an email. Nothing changed.');
  }
  const password = await ask('New password (at least 6 characters): ', true);
  if (password.length < 6) throw new Error('Too short. Nothing changed.');
  if ((await ask('Type it again: ', true)) !== password) throw new Error('The two don’t match. Nothing changed.');

  await db.query('UPDATE users SET password_hash = $2, email = $3 WHERE id = $1', [rows[0].id, await bcrypt.hash(password, 10), email])
    .catch((e) => { throw e.code === '23505' ? new Error('Another account already uses that email. Nothing changed.') : e; });
  console.log(`Done. Sign in with ${email} and your new password.`);
}

main()
  .catch((e) => { process.exitCode = 1; console.error(e.message ?? e); })
  .finally(() => { rl.close(); db.pool.end(); });
