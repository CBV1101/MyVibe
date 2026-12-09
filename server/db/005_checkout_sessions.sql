BEGIN;
ALTER TABLE mv_checkout_attempts ADD COLUMN stripe_session_id text UNIQUE CHECK(stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$');
COMMIT;
