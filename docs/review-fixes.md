# Review fixes and release checks

This follow-up fixes the final review findings on the existing branch. No
production migration, deployment, import, job activation or account creation ran.

## Changes

- Community import decisions now share conservative purchase/fee detection with
  admin publication validation. Required purchases, paid registration/tickets and
  promotions are ineligible; uncertain payment wording stays under review.
  Automatic publication also requires an explicit no-purchase statement from the
  source. An event merely advertising "free pizza" is queued when that condition
  cannot be confirmed. Existing source permission and organizer gates still apply.
- Migration 202612210006 restricts public column grants, excludes raw provider IDs
  and moderation versions, and pseudonymizes existing Typeform source-record IDs.
  Original delivery identity stays in the private inbox for retry deduplication.
  Updated public queries use a shared column allowlist; full record access uses
  admin_listing_record with a server-side database role check.
- Linked pending candidates can be rejected independently or accepted as another
  source while preserving the existing listing's fields and publication state.
  Resolutions check both candidate and listing versions and record private audit
  and provenance. Editing the actual listing remains a separate explicit review.
- SQL RLS and vote eligibility share the same occurrence resolver. Exhausted
  recurring schedules are hidden through direct table reads as well as feed and
  detail requests. Clock changes, closures and exceptions have SQL/JS agreement
  coverage.
- Free and PWYC food share the default feed and map. Category/campus controls stay
  synchronized; the price selector is removed. Sponsors remain separate.
- The landing retains its content order and CTA links with four content sections:
  About, Features, How it works, FAQ. The hero is a header and closing CTA an aside.
  Example previews are labeled, unsupported instant-publishing/alert/stock claims
  are corrected, and the fake timetable-sync button links to the actual browser.
- Compatible dependency security updates move Next.js to 16.5.3 and fix the
  baseline audit findings. PGlite and Playwright are free development-only tools;
  neither adds a hosted database, paid service or production test-data switch.

## Reproducing local checks

Results: 49 unit tests and eight isolated PostgreSQL tests passed; all six browser
cases passed (five in the full run and the corrected alert assertion in a targeted
rerun). Production build/TypeScript passed. ESLint passed with the pre-existing
Navbar image warning; targeted lint for the final preview/test changes was clean.
The dependency audit reported zero vulnerabilities. Desktop checks used 1440px
and 1024px, mobile 390px, including the real landing CTA to the signup screen.

    npm ci
    npm run test:unit
    npm run test:database
    npm run build
    npm run test:browser
    npm run lint
    npm audit

The browser suite starts a local production server on port 3000 and the separate
fixture preview on 3001. Both ports must be free. It uses a fresh headless Edge
profile on Windows and Chromium elsewhere; it never reads a personal profile.
Install the test browser in CI if needed, or set PLAYWRIGHT_CHANNEL to an existing
supported browser channel. Screenshots and failure traces go to ignored
test-results/. The fixture preview is not a production app and must not be deployed.
Fixture browser tests intentionally abort public tile requests and check the
accessible fallback while exercising real Leaflet pins. A separate live smoke
check against the local preview loaded 15 OpenStreetMap tiles successfully.

The database suite applies all six migrations to an isolated in-memory PGlite
PostgreSQL engine. Its minimal auth.users/auth.uid scaffolding simulates Supabase
roles; it does not contact GoTrue, Typeform or any remote database. It runs the
transactional SQL scripts and a connected raw-signature delivery → pending →
approval → two-account votes → serialized database reload → unpublishing flow.
It also compares SQL and application recurrence decisions across clock changes.
PGlite is single-connection: this does not verify multi-connection lock races or
real authentication-provider behavior.

## Owner release checklist

1. Take a backup of the existing database/Auth configuration and prove a restore
   into isolated staging. No production backup was created by this change.
2. Apply migrations 001–006 to staging and run the SQL tests there as the database
   owner. Migration 006 tightens column access: coordinate it with the updated
   application queries, since older application instances select now-private
   columns. Plan a maintenance window or a staged rollout that drains old code.
   Raw Typeform keys remain in the private inbox; do not restore public access to
   private identifiers as a rollback. Pause intake/review instead if necessary.
3. Configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and
   NEXT_PUBLIC_SITE_URL for staging. Invite/use an individual Auth account and
   grant its UUID in listing_admins; test an ordinary account separately.
   SUPABASE_ADMIN_EMAIL is an optional login alias, not an authorization role.
4. Configure TYPEFORM_FORM_ID, TYPEFORM_FORM_URL, TYPEFORM_FIELD_MAP,
   TYPEFORM_WEBHOOK_SECRET and TYPEFORM_INGEST_TOKEN. Store only the ingest-token
   hash in listing_ingest_keys. Map the canonical fields documented in
   submissions-moderation.md and register the authorized HTTPS staging endpoint
   /api/webhooks/typeform with the same signing secret. Keep
   TYPEFORM_SUBMISSIONS_ENABLED=false until a real provider delivery/retry reaches
   the private queue. No real provider account or webhook was configured here.
5. Validate guest/non-admin denials, direct pending/draft/expired URLs, contact
   privacy through the Data API, approval/unpublishing, sign-in return links,
   two real accounts, browser refresh persistence and competing SQL connections.
   Repeat the browser checks with real staging records and a touch device.
6. Record source and sponsor read/reuse approvals. Register only approved sources,
   verify real eligibility/location/schedule evidence and retain an honest empty
   feed when none qualify. Wat2Do/social discovery remains manual; never enable
   a disallowed API. Bomber remains a PWYC review lead until its full service
   interval/term/closures are verified.
7. Configure independent IMPORTS_DB_TOKEN/IMPORTS_CRON_SECRET and
   SPONSOR_DB_TOKEN/SPONSOR_CRON_SECRET, plus their database hashes. Keep
   IMPORTS_ENABLED, SPONSOR_SYNC_ENABLED and database enabled flags off until an
   authorized staging run passes. Validate deduplication, cancellations, failures,
   sponsor removal/expiry and that sponsor changes leave community rows untouched.
8. Confirm existing Cron/pg_net/Vault and 60-second handler support. Configure
   watsforfree_import_endpoint, watsforfree_import_cron_secret,
   watsforfree_sponsor_endpoint and watsforfree_sponsor_cron_secret in Vault.
   Only after owner approval apply the separate activation SQL: imports at
   06:00 and sponsorship at 06:15 America/Toronto. Observe staging daily runs,
   retries, stale flags and link-only sponsor fallback before production approval.

Remaining external release prerequisites are actual staging credentials/provider
delivery, real multi-connection race checks, backup/restore evidence, permission
records and owner rollout approval. Local SQL/browser checks do not replace them.
