/**
 * Spaced-repetition state per problem + a log of review sessions (feeds the activity heatmap).
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE problems
      ADD COLUMN IF NOT EXISTS review_interval integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS review_ease real NOT NULL DEFAULT 2.5,
      ADD COLUMN IF NOT EXISTS review_reps integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS last_reviewed_at timestamp
  `);
  pgm.createTable(
    'review_log',
    {
      id: 'id',
      user_id: { type: 'integer', notNull: true, references: '"users"', onDelete: 'CASCADE' },
      problem_id: { type: 'integer', notNull: true, references: '"problems"', onDelete: 'CASCADE' },
      grade: { type: 'varchar(10)', notNull: true },
      reviewed_at: { type: 'timestamp', notNull: true, default: pgm.func('current_timestamp') },
    },
    { ifNotExists: true }
  );
  pgm.createIndex('review_log', ['user_id', 'reviewed_at'], { ifNotExists: true });
};

exports.down = (pgm) => {
  pgm.dropTable('review_log', { ifExists: true });
  pgm.sql(`
    ALTER TABLE problems
      DROP COLUMN IF EXISTS review_interval,
      DROP COLUMN IF EXISTS review_ease,
      DROP COLUMN IF EXISTS review_reps,
      DROP COLUMN IF EXISTS last_reviewed_at
  `);
};
