<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## QA / visual verification

- Fixture mode (dev only, never production): `DEMO_FIXTURES=1` serves sample data from `lib/fixtures.ts`. `next.config.ts` fails the build if it is set for a production build.
- Screenshots: `node scripts/screenshots.mjs` (spawns its own dev server on :3100, or set `QA_BASE_URL` to reuse one). Output in `screenshots/` (gitignored).
- axe-core: `QA_BASE_URL=http://localhost:3100 node scripts/axe.mjs` — fails on serious/critical violations.
- Layout overflow check: `QA_BASE_URL=http://localhost:3100 node scripts/layout-check.mjs`.
- Gates: `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.
