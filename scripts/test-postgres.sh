#!/usr/bin/env bash
set -euo pipefail
psql -X -v ON_ERROR_STOP=1 -f server/db/001_accounts.sql
psql -X -v ON_ERROR_STOP=1 -f server/db/002_billing.sql
psql -X -v ON_ERROR_STOP=1 -f server/db/003_billing_reconcile.sql
psql -X -v ON_ERROR_STOP=1 -f server/db/004_checkout_attempts.sql
psql -X -v ON_ERROR_STOP=1 -f server/db/005_checkout_sessions.sql
psql -X -v ON_ERROR_STOP=1 -f server/db/006_checkout_customer.sql
psql -X -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO mv_accounts(id,did) VALUES
 ('00000000-0000-4000-8000-000000000001','did:plc:synthetic-a'),
 ('00000000-0000-4000-8000-000000000002','did:plc:synthetic-b');
INSERT INTO mv_sessions(token_hash,account_id,csrf_hash,expires_at) VALUES
 (decode(repeat('ab',32),'hex'),'00000000-0000-4000-8000-000000000001',decode(repeat('cd',32),'hex'),now()-interval '1 second'),
 (decode(repeat('ef',32),'hex'),'00000000-0000-4000-8000-000000000002',decode(repeat('12',32),'hex'),now()+interval '1 hour');
SQL
pids=()
for i in $(seq 1 24); do
 psql -X -v ON_ERROR_STOP=1 -Atc "SELECT mv_consume_usage('00000000-0000-4000-8000-000000000001','2026-01-01',5)" >/dev/null &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
 IF (SELECT used FROM mv_usage WHERE account_id='00000000-0000-4000-8000-000000000001') IS DISTINCT FROM 5 THEN RAISE EXCEPTION 'Quota race'; END IF;
 IF mv_consume_usage('00000000-0000-4000-8000-000000000002','2026-01-01',5) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Account isolation'; END IF;
 IF mv_consume_usage('00000000-0000-4000-8000-000000000001','2026-01-02',5) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Daily rollover'; END IF;
 IF (SELECT count(*) FROM mv_sessions WHERE expires_at>now())<>1 THEN RAISE EXCEPTION 'Session expiration'; END IF;
 DELETE FROM mv_accounts WHERE id='00000000-0000-4000-8000-000000000001';
 IF EXISTS(SELECT 1 FROM mv_sessions WHERE account_id='00000000-0000-4000-8000-000000000001') OR EXISTS(SELECT 1 FROM mv_usage WHERE account_id='00000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Deletion cascade'; END IF;
 IF (SELECT count(*) FROM mv_sessions)<>1 THEN RAISE EXCEPTION 'Unrelated session deleted'; END IF;
END $$;
SQL

psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$
DECLARE a uuid := '00000000-0000-4000-8000-000000000002';
BEGIN
 IF NOT mv_reconcile_billing('evt_first',a,'cus_test','sub_test','price_month','active',now()+interval '1 month') THEN RAISE EXCEPTION 'Activation failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM mv_entitlements WHERE account_id=a AND plan='pro' AND status='active') THEN RAISE EXCEPTION 'Missing Pro'; END IF;
 IF mv_reconcile_billing('evt_first',a,'cus_test','sub_test','price_month','canceled',now()) THEN RAISE EXCEPTION 'Replay accepted'; END IF;
 BEGIN
  PERFORM mv_reconcile_billing('evt_wrong',a,'cus_other','sub_test','price_month','active',now()+interval '1 month');
  RAISE EXCEPTION 'Wrong customer accepted' USING ERRCODE='22000';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Customer mismatch' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM mv_billing_events WHERE event_id='evt_wrong') THEN RAISE EXCEPTION 'Failed event committed'; END IF;
 IF NOT mv_reconcile_billing('evt_cancel',a,'cus_test','sub_test','price_month','canceled',now()) THEN RAISE EXCEPTION 'Cancellation failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM mv_entitlements WHERE account_id=a AND plan='free') THEN RAISE EXCEPTION 'Missing downgrade'; END IF;
END $$;
SQL
