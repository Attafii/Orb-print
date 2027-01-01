-- Additive migration, on the dedicated Orbprint database only. Run as the same
-- migration owner that owns orbprint.artwork and the three base quota functions.
BEGIN;

CREATE TABLE IF NOT EXISTS orbprint.challenge_window (
 scope text NOT NULL CHECK (scope='global' OR scope ~ '^ip:[a-f0-9]{64}$'),
 bucket bigint NOT NULL CHECK (bucket>=0),
 used integer NOT NULL CHECK (used>=0),
 PRIMARY KEY(scope,bucket)
);
CREATE TABLE IF NOT EXISTS orbprint.challenge_claim (
 fingerprint text PRIMARY KEY CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS challenge_claim_expires ON orbprint.challenge_claim(expires_at);
CREATE TABLE IF NOT EXISTS orbprint.artwork_ban (
 digest text PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
 blocked_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON orbprint.challenge_window,orbprint.challenge_claim,orbprint.artwork_ban FROM PUBLIC;

-- Independently bound calls to Siteverify; rejected challenges do not spend the
-- original upload-attempt budget. Same deterministic per-hour IP pseudonym.
CREATE OR REPLACE FUNCTION orbprint.reserve_challenge_attempt(p_ip_key text,p_hour bigint,p_day bigint,p_ip_limit integer,p_day_limit integer)
RETURNS TABLE(result text,retry_after integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,orbprint AS $$
DECLARE
 current_hour bigint:=floor(extract(epoch FROM clock_timestamp())/3600)::bigint;
 current_day bigint:=floor(extract(epoch FROM clock_timestamp())/86400)::bigint;
 ip_used integer; day_used integer;
BEGIN
 IF p_ip_key IS NULL OR p_hour IS NULL OR p_day IS NULL OR p_ip_limit IS NULL OR p_day_limit IS NULL OR p_ip_key !~ '^[a-f0-9]{64}$' OR p_hour<>current_hour OR p_day<>current_day OR p_ip_limit NOT BETWEEN 1 AND 12 OR p_day_limit NOT BETWEEN 1 AND 80 THEN
  RETURN QUERY SELECT 'invalid'::text,1; RETURN;
 END IF;
 PERFORM pg_advisory_xact_lock(713458221);
 DELETE FROM orbprint.challenge_window WHERE (scope='global' AND bucket<current_day-1) OR (scope<>'global' AND bucket<current_hour-1);
 SELECT coalesce((SELECT used FROM orbprint.challenge_window WHERE scope='ip:'||p_ip_key AND bucket=p_hour),0) INTO ip_used;
 SELECT coalesce((SELECT used FROM orbprint.challenge_window WHERE scope='global' AND bucket=p_day),0) INTO day_used;
 IF ip_used>=p_ip_limit THEN RETURN QUERY SELECT 'rate_ip'::text,greatest(1,((p_hour+1)*3600-floor(extract(epoch FROM clock_timestamp())))::integer); RETURN; END IF;
 IF day_used>=p_day_limit THEN RETURN QUERY SELECT 'rate_global'::text,greatest(1,((p_day+1)*86400-floor(extract(epoch FROM clock_timestamp())))::integer); RETURN; END IF;
 INSERT INTO orbprint.challenge_window(scope,bucket,used) VALUES('ip:'||p_ip_key,p_hour,1),('global',p_day,1)
 ON CONFLICT(scope,bucket) DO UPDATE SET used=orbprint.challenge_window.used+1;
 RETURN QUERY SELECT 'reserved'::text,0;
END $$;

-- Cloudflare can briefly return success to concurrent redemptions. Claim the
-- verified fingerprint and original attempt allowance in one transaction. Keep
-- claims for 10 minutes, longer than the five-minute provider token lifetime.
CREATE OR REPLACE FUNCTION orbprint.claim_publish_attempt(p_fingerprint text,p_ip_key text,p_hour bigint,p_day bigint,p_ip_limit integer,p_day_limit integer)
RETURNS TABLE(result text,retry_after integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,orbprint AS $$
BEGIN
 IF p_fingerprint IS NULL OR p_fingerprint !~ '^[a-f0-9]{64}$' THEN
  RETURN QUERY SELECT 'invalid'::text,1; RETURN;
 END IF;
 PERFORM pg_advisory_xact_lock(713458219);
 DELETE FROM orbprint.challenge_claim WHERE expires_at<=clock_timestamp();
 INSERT INTO orbprint.challenge_claim(fingerprint,expires_at) VALUES (p_fingerprint,clock_timestamp()+interval '10 minutes')
 ON CONFLICT (fingerprint) DO NOTHING;
 IF NOT FOUND THEN RETURN QUERY SELECT 'replay'::text,0; RETURN; END IF;
 RETURN QUERY SELECT * FROM orbprint.reserve_attempt(p_ip_key,p_hour,p_day,p_ip_limit,p_day_limit);
END $$;

-- Keep the old accept_image signature/grants. Its normal INSERT is protected by
-- this trigger, and shares the same transaction lock as the operator takedown.
CREATE OR REPLACE FUNCTION orbprint.reject_banned_artwork()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,orbprint AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(713458219);
 IF EXISTS (SELECT 1 FROM orbprint.artwork_ban WHERE digest=NEW.digest) THEN
  RAISE EXCEPTION USING ERRCODE='P2001',MESSAGE='Artwork digest is blocked';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orbprint_reject_banned_artwork ON orbprint.artwork;
CREATE TRIGGER orbprint_reject_banned_artwork BEFORE INSERT OR UPDATE OF digest ON orbprint.artwork
FOR EACH ROW EXECUTE FUNCTION orbprint.reject_banned_artwork();

CREATE OR REPLACE FUNCTION orbprint.takedown_image(p_digest text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,orbprint AS $$
BEGIN
 IF p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid digest'; END IF;
 PERFORM pg_advisory_xact_lock(713458219);
 INSERT INTO orbprint.artwork_ban(digest) VALUES(p_digest) ON CONFLICT (digest) DO NOTHING;
 DELETE FROM orbprint.artwork WHERE digest=p_digest;
 RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION orbprint.reserve_challenge_attempt(text,bigint,bigint,integer,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION orbprint.claim_publish_attempt(text,text,bigint,bigint,integer,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION orbprint.reject_banned_artwork() FROM PUBLIC;
REVOKE ALL ON FUNCTION orbprint.takedown_image(text) FROM PUBLIC;
COMMIT;
