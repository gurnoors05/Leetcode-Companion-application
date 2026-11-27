/**
 * The code relies on problems.topic_tags and on a unique (user_id, title) for
 * "INSERT ... ON CONFLICT (user_id, title)", but no earlier migration created them
 * (they were added to the live DB by hand). IF NOT EXISTS keeps this a no-op there.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`ALTER TABLE problems ADD COLUMN IF NOT EXISTS topic_tags text[] DEFAULT '{}'`);
  pgm.sql(`CREATE UNIQUE INDEX IF NOT EXISTS problems_user_id_title_unique ON problems (user_id, title)`);
};

exports.down = (pgm) => {
  // topic_tags is not dropped: on the live DB it predates this migration and holds real data
  pgm.sql(`DROP INDEX IF EXISTS problems_user_id_title_unique`);
};
