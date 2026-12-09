BEGIN;
CREATE FUNCTION mv_reconcile_billing(p_event text,p_account uuid,p_customer text,p_subscription text,p_price text,p_status text,p_end timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 IF p_status NOT IN ('active','trialing','past_due','unpaid','canceled','incomplete','incomplete_expired','paused') OR p_status IS NULL THEN RAISE EXCEPTION 'Invalid subscription status'; END IF;
 PERFORM 1 FROM mv_accounts WHERE id=p_account FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown account'; END IF;
 INSERT INTO mv_billing_events(event_id) VALUES(p_event) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO mv_billing_customers(account_id,stripe_customer_id) VALUES(p_account,p_customer) ON CONFLICT(account_id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM mv_billing_customers WHERE account_id=p_account AND stripe_customer_id=p_customer) THEN RAISE EXCEPTION 'Customer mismatch'; END IF;
 INSERT INTO mv_billing_subscriptions(stripe_subscription_id,account_id,price_id,status,period_end)
 VALUES(p_subscription,p_account,p_price,p_status,p_end)
 ON CONFLICT(stripe_subscription_id) DO UPDATE SET price_id=EXCLUDED.price_id,status=EXCLUDED.status,period_end=EXCLUDED.period_end,updated_at=now()
 WHERE mv_billing_subscriptions.account_id=p_account;
 IF NOT FOUND THEN RAISE EXCEPTION 'Subscription ownership mismatch'; END IF;
 INSERT INTO mv_entitlements(account_id,plan,status,expires_at)
 SELECT p_account,CASE WHEN max(period_end)>now() THEN 'pro' ELSE 'free' END,
 CASE WHEN max(period_end)>now() THEN 'active' ELSE 'cancelled' END,coalesce(max(period_end),now())
 FROM mv_billing_subscriptions WHERE account_id=p_account AND status='active'
 ON CONFLICT(account_id) DO UPDATE SET plan=EXCLUDED.plan,status=EXCLUDED.status,expires_at=EXCLUDED.expires_at;
 RETURN true;
END $$;
COMMIT;
