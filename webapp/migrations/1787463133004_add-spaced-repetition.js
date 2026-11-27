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
    ALTER TABLE problem_patterns
      ADD COLUMN IF NOT EXISTS interval_days integer DEFAULT 1,
      ADD COLUMN IF NOT EXISTS ease_factor real DEFAULT 2.5,
      ADD COLUMN IF NOT EXISTS review_mode text DEFAULT 'algorithm';
    UPDATE problem_patterns 
      SET review_mode = 'algorithm' 
      WHERE review_mode IS NULL OR review_mode NOT IN ('algorithm', 'manual');
    DO $$ BEGIN
      ALTER TABLE problem_patterns ADD CONSTRAINT check_review_mode CHECK (review_mode IN ('algorithm', 'manual'));
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.down = (pgm) => {
  pgm.dropConstraint('problem_patterns', 'check_review_mode', { ifExists: true });
  pgm.dropColumns('problem_patterns', ['interval_days', 'ease_factor', 'review_mode'], { ifExists: true });
};
