/**
 * Friends activity: each user's weekly goal (problems per week) and whether friends see their activity.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS weekly_goal integer NOT NULL DEFAULT 5,
      ADD COLUMN IF NOT EXISTS share_activity boolean NOT NULL DEFAULT true;
    DO $$ BEGIN
      ALTER TABLE users ADD CONSTRAINT check_weekly_goal CHECK (weekly_goal BETWEEN 1 AND 100);
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`ALTER TABLE users DROP COLUMN IF EXISTS weekly_goal, DROP COLUMN IF EXISTS share_activity;`);
};
