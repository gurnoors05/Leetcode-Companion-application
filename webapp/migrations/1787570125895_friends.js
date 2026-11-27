/**
 * Friends: an invite link per user, mutual friendships, and a "Friends" visibility for solutions.
 * Also creates solution_share_aliases for databases that ran 1787570125894 before it existed.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS solution_share_aliases (
      token text PRIMARY KEY,
      solution_id integer NOT NULL REFERENCES problem_patterns(id) ON DELETE CASCADE
    );

    ALTER TABLE problem_patterns DROP CONSTRAINT IF EXISTS check_visibility;
    ALTER TABLE problem_patterns ADD CONSTRAINT check_visibility CHECK (visibility IN ('PRIVATE', 'FRIENDS', 'UNLISTED', 'PUBLIC'));

    -- One reusable invite link per user; resetting it makes old links stop working
    ALTER TABLE users ADD COLUMN IF NOT EXISTS friend_invite_token text UNIQUE;

    -- Stored in both directions, so "my friends" is one indexed lookup
    CREATE TABLE friendships (
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      friend_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at timestamp NOT NULL DEFAULT current_timestamp,
      PRIMARY KEY (user_id, friend_id),
      CHECK (user_id <> friend_id)
    );
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE friendships;
    ALTER TABLE users DROP COLUMN friend_invite_token;
    UPDATE problem_patterns SET visibility = 'PRIVATE' WHERE visibility = 'FRIENDS';
    ALTER TABLE problem_patterns DROP CONSTRAINT IF EXISTS check_visibility;
    ALTER TABLE problem_patterns ADD CONSTRAINT check_visibility CHECK (visibility IN ('PRIVATE', 'UNLISTED', 'PUBLIC'));
  `);
};
