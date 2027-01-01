-- Apply ONLY to the dedicated Orbprint Neon branch, through a migration role.
BEGIN;
CREATE SCHEMA IF NOT EXISTS orbprint;
CREATE TABLE IF NOT EXISTS orbprint.artwork (
 digest text PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
 png bytea NOT NULL CHECK (octet_length(png) BETWEEN 57 AND 3145728),
 size_bytes integer GENERATED ALWAYS AS (octet_length(png)) STORED,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE orbprint.artwork ADD COLUMN IF NOT EXISTS size_bytes integer GENERATED ALWAYS AS (octet_length(png)) STORED;
CREATE TABLE IF NOT EXISTS orbprint.upload_window (
 scope text NOT NULL CHECK (scope='global' OR scope ~ '^ip:[a-f0-9]{64}$'),
 bucket bigint NOT NULL CHECK (bucket>=0),
 used integer NOT NULL CHECK (used>=0),
 PRIMARY KEY(scope,bucket)
);
-- Serialize the tiny beta upload workload in one transaction, including dedup and all quota decisions.
CREATE OR REPLACE FUNCTION orbprint.accept_image(p_digest text,p_base64 text,p_ip_key text,p_hour bigint,p_day bigint,p_ip_limit integer,p_day_limit integer,p_max_images integer,p_max_bytes integer)
RETURNS TABLE(result text,retry_after integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,orbprint AS $$
DECLARE
 b bytea; existing boolean; ip_used integer; day_used integer; n bigint; used_bytes bigint;
 current_hour bigint:=floor(extract(epoch FROM clock_timestamp())/3600)::bigint;
 current_day bigint:=floor(extract(epoch FROM clock_timestamp())/86400)::bigint;
BEGIN
 IF p_digest IS NULL OR p_base64 IS NULL OR p_ip_key IS NULL OR p_hour IS NULL OR p_day IS NULL OR p_ip_limit IS NULL OR p_day_limit IS NULL OR p_max_images IS NULL OR p_max_bytes IS NULL OR p_digest !~ '^[a-f0-9]{64}$' OR p_ip_key !~ '^[a-f0-9]{64}$' OR length(p_base64)>4194304 OR p_hour<>current_hour OR p_day<>current_day OR p_ip_limit NOT BETWEEN 1 AND 3 OR p_day_limit NOT BETWEEN 1 AND 20 OR p_max_images NOT BETWEEN 1 AND 200 OR p_max_bytes NOT BETWEEN 1 AND 104857600 THEN
   RETURN QUERY SELECT 'invalid'::text,1; RETURN;
 END IF;
 b:=decode(p_base64,'base64');
 IF octet_length(b) NOT BETWEEN 57 AND 3145728 OR encode(sha256(b),'hex')<>p_digest THEN RETURN QUERY SELECT 'invalid'::text,1; RETURN; END IF;
 PERFORM pg_advisory_xact_lock(713458219);
 -- Discard stale pseudonymous buckets; no raw addresses or durable IP identifiers.
 DELETE FROM orbprint.upload_window WHERE (scope='global' AND bucket<current_day-1) OR (scope<>'global' AND bucket<current_hour-1);
 SELECT coalesce((SELECT used FROM orbprint.upload_window WHERE scope='ip:'||p_ip_key AND bucket=p_hour),0) INTO ip_used;
 SELECT coalesce((SELECT used FROM orbprint.upload_window WHERE scope='global' AND bucket=p_day),0) INTO day_used;
 IF ip_used>=p_ip_limit THEN RETURN QUERY SELECT 'rate_ip'::text,greatest(1,((p_hour+1)*3600-floor(extract(epoch FROM clock_timestamp())))::integer);RETURN;END IF;
 IF day_used>=p_day_limit THEN RETURN QUERY SELECT 'rate_global'::text,greatest(1,((p_day+1)*86400-floor(extract(epoch FROM clock_timestamp())))::integer);RETURN;END IF;
 SELECT EXISTS(SELECT 1 FROM orbprint.artwork WHERE digest=p_digest) INTO existing;
 IF NOT existing THEN
  SELECT count(*),coalesce(sum(octet_length(png)),0) INTO n,used_bytes FROM orbprint.artwork;
  IF n>=p_max_images OR used_bytes+octet_length(b)>p_max_bytes THEN RETURN QUERY SELECT 'capacity'::text,3600;RETURN;END IF;
  INSERT INTO orbprint.artwork(digest,png) VALUES(p_digest,b);
 END IF;
 INSERT INTO orbprint.upload_window(scope,bucket,used) VALUES('ip:'||p_ip_key,p_hour,1),('global',p_day,1)
 ON CONFLICT(scope,bucket) DO UPDATE SET used=orbprint.upload_window.used+1;
 RETURN QUERY SELECT CASE WHEN existing THEN 'existing' ELSE 'created' END,0;
END $$;
CREATE TABLE IF NOT EXISTS orbprint.attempt_window (
 scope text NOT NULL CHECK (scope='global' OR scope ~ '^ip:[a-f0-9]{64}$'),
 bucket bigint NOT NULL CHECK (bucket>=0),
 used integer NOT NULL CHECK (used>=0),
 PRIMARY KEY(scope,bucket)
);
CREATE OR REPLACE FUNCTION orbprint.reserve_attempt(p_ip_key text,p_hour bigint,p_day bigint,p_ip_limit integer,p_day_limit integer)
RETURNS TABLE(result text,retry_after integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,orbprint AS $$
DECLARE ip_used integer; day_used integer; current_hour bigint:=floor(extract(epoch FROM clock_timestamp())/3600)::bigint;current_day bigint:=floor(extract(epoch FROM clock_timestamp())/86400)::bigint;
BEGIN
 IF p_ip_key IS NULL OR p_hour IS NULL OR p_day IS NULL OR p_ip_limit IS NULL OR p_day_limit IS NULL OR p_ip_key !~ '^[a-f0-9]{64}$' OR p_hour<>current_hour OR p_day<>current_day OR p_ip_limit NOT BETWEEN 1 AND 6 OR p_day_limit NOT BETWEEN 1 AND 40 THEN RETURN QUERY SELECT 'invalid'::text,1;RETURN;END IF;
 PERFORM pg_advisory_xact_lock(713458219);
 DELETE FROM orbprint.attempt_window WHERE (scope='global' AND bucket<current_day-1) OR (scope<>'global' AND bucket<current_hour-1);
 SELECT coalesce((SELECT used FROM orbprint.attempt_window WHERE scope='ip:'||p_ip_key AND bucket=p_hour),0) INTO ip_used;
 SELECT coalesce((SELECT used FROM orbprint.attempt_window WHERE scope='global' AND bucket=p_day),0) INTO day_used;
 IF ip_used>=p_ip_limit THEN RETURN QUERY SELECT 'rate_ip'::text,greatest(1,((p_hour+1)*3600-floor(extract(epoch FROM clock_timestamp())))::integer);RETURN;END IF;
 IF day_used>=p_day_limit THEN RETURN QUERY SELECT 'rate_global'::text,greatest(1,((p_day+1)*86400-floor(extract(epoch FROM clock_timestamp())))::integer);RETURN;END IF;
 INSERT INTO orbprint.attempt_window(scope,bucket,used) VALUES('ip:'||p_ip_key,p_hour,1),('global',p_day,1) ON CONFLICT(scope,bucket) DO UPDATE SET used=orbprint.attempt_window.used+1;
 RETURN QUERY SELECT 'reserved'::text,0;
END $$;

CREATE TABLE IF NOT EXISTS orbprint.read_window (
 scope text NOT NULL CHECK (scope='global' OR scope ~ '^ip:[a-f0-9]{64}$'),
 bucket bigint NOT NULL CHECK (bucket>=0), used integer NOT NULL CHECK (used>=0), PRIMARY KEY(scope,bucket)
);
CREATE OR REPLACE FUNCTION orbprint.reserve_read(p_ip_key text,p_hour bigint,p_day bigint,p_ip_limit integer,p_day_limit integer)
RETURNS TABLE(result text,retry_after integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,orbprint AS $$
DECLARE ip_used integer;day_used integer;current_hour bigint:=floor(extract(epoch FROM clock_timestamp())/3600)::bigint;current_day bigint:=floor(extract(epoch FROM clock_timestamp())/86400)::bigint;
BEGIN
 IF p_ip_key IS NULL OR p_hour IS NULL OR p_day IS NULL OR p_ip_limit IS NULL OR p_day_limit IS NULL OR p_ip_key !~ '^[a-f0-9]{64}$' OR p_hour<>current_hour OR p_day<>current_day OR p_ip_limit NOT BETWEEN 1 AND 120 OR p_day_limit NOT BETWEEN 1 AND 2000 THEN RETURN QUERY SELECT 'invalid'::text,1;RETURN;END IF;
 PERFORM pg_advisory_xact_lock(713458220);
 DELETE FROM orbprint.read_window WHERE (scope='global' AND bucket<current_day-1) OR (scope<>'global' AND bucket<current_hour-1);
 SELECT coalesce((SELECT used FROM orbprint.read_window WHERE scope='ip:'||p_ip_key AND bucket=p_hour),0) INTO ip_used;
 SELECT coalesce((SELECT used FROM orbprint.read_window WHERE scope='global' AND bucket=p_day),0) INTO day_used;
 IF ip_used>=p_ip_limit THEN RETURN QUERY SELECT 'rate_ip'::text,greatest(1,((p_hour+1)*3600-floor(extract(epoch FROM clock_timestamp())))::integer);RETURN;END IF;
 IF day_used>=p_day_limit THEN RETURN QUERY SELECT 'rate_global'::text,greatest(1,((p_day+1)*86400-floor(extract(epoch FROM clock_timestamp())))::integer);RETURN;END IF;
 INSERT INTO orbprint.read_window(scope,bucket,used) VALUES('ip:'||p_ip_key,p_hour,1),('global',p_day,1) ON CONFLICT(scope,bucket) DO UPDATE SET used=orbprint.read_window.used+1;
 RETURN QUERY SELECT 'reserved'::text,0;
END $$;

REVOKE ALL ON SCHEMA orbprint FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA orbprint FROM PUBLIC;
REVOKE ALL ON FUNCTION orbprint.accept_image(text,text,text,bigint,bigint,integer,integer,integer,integer) FROM PUBLIC;
-- Runtime role receives USAGE on schema, SELECT(digest,png,size_bytes) on artwork and EXECUTE of the three quota functions;
-- SECURITY DEFINER owners are migration roles; fixed search path; never grant table mutation to runtime.
REVOKE ALL ON FUNCTION orbprint.reserve_attempt(text,bigint,bigint,integer,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION orbprint.reserve_read(text,bigint,bigint,integer,integer) FROM PUBLIC;
COMMIT;
