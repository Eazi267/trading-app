-- Pulse backend — Migration 35: random, structured IDs (Stage 46).
--
-- Why: the old IDs ended in a running number (PM-C-2611-0042, PM-D-261101-00040) and carried the date. Anyone could
-- open two accounts, subtract, and read off how many clients and transactions the business has. New format:
--
--     XM - C - K7R4 - M2QX - 9
--     |    |   |      |      +-- check character (catches a mistyped or misread ID)
--     |    |   |      +--------- 4 random characters
--     |    |   +---------------- 4 random characters
--     |    +-------------------- type: C/A account, D deposit, W withdrawal, F fee, P fee payment, S session result,
--     |                          R released profit, B referral bonus, G sign-up bonus, E event bonus, A adjustment,
--     |                          V reversal, X other, T support case (ticket)
--     +------------------------- the company letters from Business Settings
--
-- The random characters come from 27 symbols: digits 2-9 and consonants without L and Y. No vowels (an ID can never
-- spell a word), no 0/O or 1/I/L (easy to read out loud and to type from a screenshot).
-- Randomness comes from the database's strong random generator (gen_random_uuid), never from a counter or the clock.

CREATE OR REPLACE FUNCTION ref_letter(kind TEXT) RETURNS TEXT AS $$
  SELECT CASE kind
    WHEN 'deposit' THEN 'D' WHEN 'withdrawal' THEN 'W' WHEN 'fee' THEN 'F' WHEN 'fee_payment' THEN 'P'
    WHEN 'session_settlement' THEN 'S' WHEN 'capped_profit_release' THEN 'R'
    WHEN 'referral_bonus' THEN 'B' WHEN 'signup_bonus' THEN 'G' WHEN 'event_bonus' THEN 'E'
    WHEN 'adjustment' THEN 'A' WHEN 'reversal' THEN 'V' ELSE 'X'
  END
$$ LANGUAGE sql IMMUTABLE;

-- The check character: every symbol gets a value (type letter A=1..Z=26, random characters 0..26 by their place in the
-- alphabet), each value is multiplied by its own weight (none divisible by 3), the sum is taken modulo 27.
-- That catches every single wrong character and every swap of two neighbouring characters.
-- (The same formula is in server/src/utils/uid.js; a test checks they always agree.)
CREATE OR REPLACE FUNCTION ref_check(letter TEXT, body TEXT) RETURNS TEXT AS $$
DECLARE
  alphabet CONSTANT TEXT := '23456789BCDFGHJKMNPQRSTVWXZ';
  weights CONSTANT INT[] := ARRAY[1,2,4,5,7,8,10,11,13];
  total INT := (ascii(letter) - 64) * 1;
  i INT;
BEGIN
  FOR i IN 1..8 LOOP
    total := total + (strpos(alphabet, substr(body, i, 1)) - 1) * weights[i + 1];
  END LOOP;
  RETURN substr(alphabet, (total % 27) + 1, 1);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- A fresh random ID: prefix, type letter, 8 random characters, check character.
-- Bytes of 243 or more are skipped so every symbol is equally likely (243 = 9 x 27).
-- The uuid's version and variant bits are fixed, so bytes 6 and 8 are never used.
CREATE OR REPLACE FUNCTION random_ref(prefix TEXT, letter TEXT) RETURNS TEXT AS $$
DECLARE
  alphabet CONSTANT TEXT := '23456789BCDFGHJKMNPQRSTVWXZ';
  picks CONSTANT INT[] := ARRAY[0,1,2,3,4,5,7,9,10,11,12,13,14,15];
  raw BYTEA;
  body TEXT := '';
  b INT;
  j INT;
BEGIN
  WHILE length(body) < 8 LOOP
    raw := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    FOR j IN 1..14 LOOP
      EXIT WHEN length(body) = 8;
      b := get_byte(raw, picks[j]);
      IF b < 243 THEN body := body || substr(alphabet, (b % 27) + 1, 1); END IF;
    END LOOP;
  END LOOP;
  RETURN prefix || '-' || letter || '-' || substr(body, 1, 4) || '-' || substr(body, 5, 4) || '-' || ref_check(letter, body);
END;
$$ LANGUAGE plpgsql VOLATILE;

-- Is this text a well-formed ID of the new kind (any company letters)?
CREATE OR REPLACE FUNCTION ref_valid(ref TEXT) RETURNS BOOLEAN AS $$
  SELECT ref ~ '^[A-Z]{2,4}-[A-Z]-[2-9BCDFGHJKMNPQRSTVWXZ]{4}-[2-9BCDFGHJKMNPQRSTVWXZ]{4}-[2-9BCDFGHJKMNPQRSTVWXZ]$'
     AND ref_check(split_part(ref, '-', 2), split_part(ref, '-', 3) || split_part(ref, '-', 4)) = split_part(ref, '-', 5)
$$ LANGUAGE sql IMMUTABLE;

-- The company letters currently chosen in Business Settings.
CREATE OR REPLACE FUNCTION current_id_prefix() RETURNS TEXT AS $$
  SELECT COALESCE(NULLIF((SELECT data->>'idPrefix' FROM settings WHERE id = 1), ''), 'PU')
$$ LANGUAGE sql STABLE;

-- Transactions: the old running-number function is gone; the trigger now picks a random, unused ID.
DROP FUNCTION IF EXISTS transaction_ref(TEXT, TEXT, TIMESTAMPTZ, INTEGER);

CREATE OR REPLACE FUNCTION set_transaction_ref() RETURNS TRIGGER AS $$
DECLARE r TEXT;
BEGIN
  IF NEW.ref IS NULL THEN
    LOOP
      r := random_ref(current_id_prefix(), ref_letter(NEW.type::text));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM transactions WHERE ref = r);
    END LOOP;
    NEW.ref := r;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Support cases get a public reference too (they were "Case #12", a running count of every case ever opened).
ALTER TABLE support_cases ADD COLUMN IF NOT EXISTS ref TEXT;

CREATE OR REPLACE FUNCTION set_case_ref() RETURNS TRIGGER AS $$
DECLARE r TEXT;
BEGIN
  IF NEW.ref IS NULL THEN
    LOOP
      r := random_ref(current_id_prefix(), 'T');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM support_cases WHERE ref = r);
    END LOOP;
    NEW.ref := r;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS support_cases_set_ref ON support_cases;
CREATE TRIGGER support_cases_set_ref BEFORE INSERT ON support_cases
  FOR EACH ROW EXECUTE FUNCTION set_case_ref();

UPDATE support_cases SET ref = random_ref(current_id_prefix(), 'T') WHERE ref IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS support_cases_ref_unique ON support_cases (ref);

-- Case resolutions that point at a support case now show its reference instead of "Case #12".
UPDATE support_actions a SET case_ref = sc.ref FROM support_cases sc WHERE a.support_case_id = sc.id;

-- When old IDs are replaced (Business Settings -> IDs and references -> Update existing IDs), the old value is kept here
-- so it can still be found: pasted from an old email, a statement, the audit log.
CREATE TABLE IF NOT EXISTS id_aliases (
  id          SERIAL PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('account', 'transaction', 'case')),
  entity_id   INTEGER NOT NULL,
  old_value   TEXT NOT NULL,
  new_value   TEXT NOT NULL,
  batch       UUID NOT NULL,
  changed_by  INTEGER,
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_id_aliases_old ON id_aliases (old_value);
CREATE INDEX IF NOT EXISTS idx_id_aliases_entity ON id_aliases (kind, entity_id);
