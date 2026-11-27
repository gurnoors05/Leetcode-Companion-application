/**
 * A review date is a calendar day, not an instant. As a timestamp it was serialized as midnight UTC,
 * which shows as the previous day west of UTC. server/lib/db.ts returns DATE columns as 'YYYY-MM-DD'.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`ALTER TABLE problems ALTER COLUMN next_review_date TYPE date USING next_review_date::date`);
};

exports.down = (pgm) => {
  pgm.sql(`ALTER TABLE problems ALTER COLUMN next_review_date TYPE timestamp USING next_review_date::timestamp`);
};
