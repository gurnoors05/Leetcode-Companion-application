/**
 * AI analysis fields. This file used to be disabled (.bak) while the columns were added to the live DB
 * by other means, so it must be a no-op when they already exist. `npm run migrate` passes
 * --no-check-order so this can still run on a DB where later migrations were applied first.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE problem_patterns
      ADD COLUMN IF NOT EXISTS ai_suggested_patterns jsonb,
      ADD COLUMN IF NOT EXISTS ai_time_complexity text,
      ADD COLUMN IF NOT EXISTS ai_space_complexity text,
      ADD COLUMN IF NOT EXISTS ai_reasoning text,
      ADD COLUMN IF NOT EXISTS ai_verified boolean DEFAULT false
  `);
};

exports.down = (pgm) => {
  pgm.dropColumns('problem_patterns', ['ai_suggested_patterns', 'ai_time_complexity', 'ai_space_complexity', 'ai_reasoning', 'ai_verified'], { ifExists: true });
};
