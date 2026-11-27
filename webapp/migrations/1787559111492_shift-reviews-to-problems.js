/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE problems ADD COLUMN IF NOT EXISTS next_review_date timestamp;
    ALTER TABLE problem_patterns
      DROP COLUMN IF EXISTS next_review_date,
      DROP COLUMN IF EXISTS interval_days,
      DROP COLUMN IF EXISTS ease_factor,
      DROP COLUMN IF EXISTS review_mode;
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.down = (pgm) => {
  pgm.addColumns('problem_patterns', {
    next_review_date: { type: 'timestamp', notNull: false },
    interval_days: { type: 'integer', notNull: true, default: 1 },
    ease_factor: { type: 'double precision', notNull: true, default: 2.5 },
    review_mode: { type: 'text', notNull: true, default: 'algorithm' },
  }, { ifNotExists: true });

  pgm.dropColumn('problems', 'next_review_date', { ifExists: true });
};
