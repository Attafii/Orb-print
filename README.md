# Orbprint

Free developer identity artwork for GitHub profile READMEs. Create automatically from a bounded public repository-language snapshot or choose from the visual collection. Includes 26 original Orbprint vector styles and, when explicitly authorized in the build, 11 source-faithful Fancy Orb glass presets. Automatic selection is deterministic artistic variation, not personality or skill inference.

- No account, payment, external AI, private GitHub scopes, automatic GitHub edits or tracking.
- Static SVG/PNG downloads; versioned SVG image links when durable service is running. Experimental four-second animated SVG; GitHub/Camo playback not yet verified.
- Protected visual-only preview may run without Neon and supports local generation/downloads only. It does not create durable image links.
- Production candidate supports verified dedicated Neon storage, quotas, protected auth, and canonical bounded PNGs. Public release is not approved.

See [LAUNCH.md](LAUNCH.md) for build/runtime/deployment and database gates, [ATTRIBUTION.md](ATTRIBUTION.md) for source credits, and [db/schema.sql](db/schema.sql) for the isolated migration.

Use Node 24.x. Run `npm ci` then `npm test`. Build a fresh release artifact using `npm run build` with explicit flags; deploy only the reviewed artifact, never this source tree. Vercel template is copied into the release artifact. Provision secrets only in encrypted hosting environment. The prior local development preview is independent.
