# Animated Orbprint storage operations

This additive migration is only for Orbprint’s dedicated Neon database. Apply db/schema.sql and db/public-upload.sql first on a fresh branch, then db/animated-gif.sql. Use the same schema-owner role; never use the runtime role for migration. Apply to protected preview before applying to production. Rerunning an older base migration after the animated migration redefines functions, so if a full migration sequence is repeated, always finish with db/animated-gif.sql.

Grant the restricted runtime role the following new permissions (substitute its exact name in staging):

```sql
GRANT SELECT(digest,gif,size_bytes) ON orbprint.artwork_gif TO orbprint_runtime_prod;
GRANT EXECUTE ON FUNCTION orbprint.accept_gif(text,text,text,bigint,bigint,integer,integer,integer,integer) TO orbprint_runtime_prod;
```

Retain the existing PNG table and grants. Never grant table writes or owner membership. The runtime must not execute takedown_image, read ban tables, or mutate GIF/PNG rows directly. Ensure PUBLIC has no new privileges. apply as owner in a transactional migration, then verify exact grants, anonymous read, and a synthetic limited publish from the deployed app.

The updated accept_image retains the old signature and existing explicit role grants. PNGs and GIFs share the advisory lock, accepted hourly/daily counters, global row/byte capacity, verification attempts, read quotas, and digest ban. Old artifacts still read only the PNG table and cannot serve GIF bytes under PNG URLs. Roll back the app without reverting this database migration; old uploads will still respect total storage. A full rollback to the old app temporarily stops serving GIF links, so for operational incidents prefer the independent switch and redeploy the same feature artifact with ORB_ANIMATED_UPLOADS=false, leaving reads intact.

Set ORB_ANIMATED_EXPORT=true only with the matching animated public build. For any new animated release leave ORB_ANIMATED_UPLOADS=false initially; enable it separately once signed-out staging verification passes and the primary ORB_PUBLIC_GLASS_UPLOADS switch is on. No additional Turnstile keys or scopes. POST /glass-animation retains the original fixed-length V1 indexed packet (22 frames at 360×375, 2,986,896 bytes). POST /glass-animation-v2 accepts only the compact 19-pose V2 packet (2,036,192 bytes) and canonically mirrors it into 36 frames at 320×334, 120 ms per frame. POST /glass-animation-v3 uses the identical fixed byte length/dimensions, reserves index 0 for binary transparency, and uses full-frame disposal-to-background. All three use application/octet-stream; no external GIF files or unchecked GIF streams are accepted. Invalid content never reaches storage. The fully encoded GIF is digest addressed at /glass/<digest>.gif and served image/gif with a five-minute revalidation window.

Use the same private takedown procedure documented in PUBLIC_LAUNCH.md; the check and confirmation cover both PNG and GIF tables. A takedown cannot purge GitHub’s image proxy or copies downloaded by visitors.
