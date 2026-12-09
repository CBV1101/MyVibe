BEGIN;
CREATE TABLE mv_billing_customers (
 account_id uuid PRIMARY KEY REFERENCES mv_accounts(id) ON DELETE CASCADE,
 stripe_customer_id text NOT NULL UNIQUE CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$')
);
CREATE TABLE mv_billing_subscriptions (
 stripe_subscription_id text PRIMARY KEY CHECK (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
 account_id uuid NOT NULL REFERENCES mv_billing_customers(account_id) ON DELETE CASCADE,
 price_id text NOT NULL CHECK (price_id ~ '^price_[A-Za-z0-9]+$'),
 status text NOT NULL,
 period_end timestamptz NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mv_billing_subscriptions_account ON mv_billing_subscriptions(account_id);
CREATE TABLE mv_billing_events (
 event_id text PRIMARY KEY CHECK (event_id ~ '^evt_[A-Za-z0-9]+$'),
 processed_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
