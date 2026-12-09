BEGIN;
CREATE TABLE mv_checkout_attempts (
 account_id uuid PRIMARY KEY REFERENCES mv_accounts(id) ON DELETE CASCADE,
 attempt_id uuid NOT NULL UNIQUE,
 plan text NOT NULL CHECK(plan IN ('monthly','annual')),
 created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
