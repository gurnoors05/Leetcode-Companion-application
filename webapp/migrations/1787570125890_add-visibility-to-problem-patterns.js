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
      ADD COLUMN IF NOT EXISTS visibility varchar(50) NOT NULL DEFAULT 'PRIVATE',
      ADD COLUMN IF NOT EXISTS share_token text;
    DO $$ BEGIN
      ALTER TABLE problem_patterns ADD CONSTRAINT check_visibility CHECK (visibility IN ('PRIVATE', 'UNLISTED', 'PUBLIC'));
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
  pgm.dropConstraint('problem_patterns', 'check_visibility', { ifExists: true });
  pgm.dropColumn('problem_patterns', 'share_token', { ifExists: true });
  pgm.dropColumn('problem_patterns', 'visibility', { ifExists: true });
};
