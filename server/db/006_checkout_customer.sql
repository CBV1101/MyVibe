BEGIN;
ALTER TABLE mv_checkout_attempts ADD COLUMN stripe_customer_id text CHECK(stripe_customer_id ~ '^cus_[A-Za-z0-9]+$');
COMMIT;
