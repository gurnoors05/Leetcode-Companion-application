/**
 * OA questions: problems from an online assessment. They have a company and the question text,
 * and usually no LeetCode link (so leetcode_url becomes optional).
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE problems
      ALTER COLUMN leetcode_url DROP NOT NULL,
      ADD COLUMN IF NOT EXISTS source varchar(20) NOT NULL DEFAULT 'leetcode',
      ADD COLUMN IF NOT EXISTS company varchar(100),
      ADD COLUMN IF NOT EXISTS role varchar(100),
      ADD COLUMN IF NOT EXISTS asked_on date,
      ADD COLUMN IF NOT EXISTS statement text;
    DO $$ BEGIN
      ALTER TABLE problems ADD CONSTRAINT check_source CHECK (source IN ('leetcode', 'oa'));
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;
    CREATE INDEX IF NOT EXISTS problems_user_source_index ON problems (user_id, source);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS problems_user_source_index;
    ALTER TABLE problems 
      DROP COLUMN IF EXISTS source, 
      DROP COLUMN IF EXISTS company, 
      DROP COLUMN IF EXISTS role, 
      DROP COLUMN IF EXISTS asked_on, 
      DROP COLUMN IF EXISTS statement;
    UPDATE problems SET leetcode_url = '' WHERE leetcode_url IS NULL;
    ALTER TABLE problems ALTER COLUMN leetcode_url SET NOT NULL;
  `);
};
