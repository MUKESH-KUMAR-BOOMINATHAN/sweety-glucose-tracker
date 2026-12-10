-- One optional profile per user: basic body details plus that user's own glucose targets.
-- A user with no row simply uses the standard defaults (see constants/profile.js), so existing
-- accounts need no backfill. The CHECKs repeat the API's rules so bad data cannot get in any way.
CREATE TABLE user_profiles (
  user_id          INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,

  birth_date       DATE,
  height_cm        INTEGER       CHECK (height_cm BETWEEN 50 AND 250),
  weight_kg        NUMERIC(4, 1) CHECK (weight_kg BETWEEN 10 AND 400),

  very_low         INTEGER       NOT NULL CHECK (very_low BETWEEN 40 AND 90),
  low              INTEGER       NOT NULL CHECK (low BETWEEN 50 AND 100),
  fasting_high     INTEGER       NOT NULL CHECK (fasting_high BETWEEN 90 AND 200),
  after_meal_high  INTEGER       NOT NULL CHECK (after_meal_high BETWEEN 120 AND 300),
  very_high        INTEGER       NOT NULL CHECK (very_high BETWEEN 180 AND 400),
  a1c_goal         NUMERIC(3, 1) NOT NULL CHECK (a1c_goal BETWEEN 5 AND 12),
  in_target_goal   INTEGER       NOT NULL CHECK (in_target_goal BETWEEN 1 AND 100),

  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CHECK (very_low < low),
  CHECK (low < fasting_high),
  CHECK (fasting_high <= after_meal_high),
  CHECK (after_meal_high < very_high)
);
