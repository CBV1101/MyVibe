BEGIN;
CREATE TABLE mv_accounts (
 id uuid PRIMARY KEY,
 did text NOT NULL UNIQUE CHECK (length(did) BETWEEN 1 AND 256),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE mv_sessions (
 token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash)=32),
 account_id uuid NOT NULL REFERENCES mv_accounts(id) ON DELETE CASCADE,
 csrf_hash bytea NOT NULL CHECK (octet_length(csrf_hash)=32),
 expires_at timestamptz NOT NULL
);
CREATE INDEX mv_sessions_account ON mv_sessions(account_id);
CREATE INDEX mv_sessions_expiry ON mv_sessions(expires_at);
CREATE TABLE mv_entitlements (
 account_id uuid PRIMARY KEY REFERENCES mv_accounts(id) ON DELETE CASCADE,
 plan text NOT NULL CHECK (plan IN ('free','pro')),
 status text NOT NULL CHECK (status IN ('active','cancelled')),
 expires_at timestamptz NOT NULL
);
CREATE TABLE mv_usage (
 account_id uuid NOT NULL REFERENCES mv_accounts(id) ON DELETE CASCADE,
 utc_day date NOT NULL,
 used integer NOT NULL CHECK (used > 0),
 PRIMARY KEY(account_id,utc_day)
);
-- One atomic statement, including concurrent callers. No draft content.
CREATE FUNCTION mv_consume_usage(p_account uuid,p_day date,p_limit integer)
RETURNS integer LANGUAGE sql SECURITY INVOKER AS $$
 INSERT INTO mv_usage(account_id,utc_day,used)
 SELECT p_account,p_day,1 WHERE p_limit > 0
 ON CONFLICT(account_id,utc_day) DO UPDATE SET used=mv_usage.used+1
 WHERE mv_usage.used < p_limit
 RETURNING used;
$$;
COMMIT;
