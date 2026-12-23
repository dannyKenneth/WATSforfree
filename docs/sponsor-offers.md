# Chef On Call sponsorship

The authenticated /listings route renders a separately labeled "Sponsored by Chef
On Call" block before submissions, the community map/controls, and all recurring or
one-off community cards, only after the server verifies the signed-in user. Public
pages, including /login, do not load or render the banner. Sponsor data never enters community_listings, map inputs, category/free-only
filters, vote state or community sorting. The official link is always
https://chefoncalldelivery.com/studentdeals, including empty/error/unconfigured states.

## Actual source and behavior

Inspected December 21, 2026: the official page and robots.txt returned 200.
robots allows public reads; no private endpoint is used. The page explicitly
loads /student-offers.js and selects a market/date-dependent campaign. The
implemented adapter reads the public HTML and that linked public renderer.
It uses the existing bounded HTTPS/robots fetcher (no redirects, public pinned
IPv4 only, size/time limits, rate-limit backoff). An owner must document permitted
automated access and sponsor republication approval before scheduling.

The renderer is parsed as syntax using Acorn already bundled in Next.js; fetched
JavaScript is never executed. A bounded reader supports only the data expressions,
date comparisons and branch/return statements used by the current campaign
selector. Unsupported code or changed markup fails closed. The selector is
explicitly checked for Waterloo selection; the request uses campus=waterloo.
Only the selected campaign and the offer slots actually rendered by the public
page are normalized. Counts come from the page/data, never a fixed offer total.
Past, other-market and not-yet-selected campaigns are never copied into storage.
No coupon code fields are evaluated, stored, logged or sent to clients; redemption
stays at the official link. Public data assets may contain other campaigns, so
do not replace this selection logic with a regex that extracts every offer.

Titles, advertised prices/purchase thresholds, full qualifying copy, channel and
fine print are preserved. Stated date ranges use Toronto midnight boundaries
(end date inclusive on source, exclusive next midnight in storage). Unsupported
or conflicting date wording fails the entire snapshot. Dates remain null if not
stated; the verification freshness limit still applies. No invented terms,
images, coupon codes or geocoding are added.

Live read-only CLI verification succeeded on December 21: the current Waterloo
campaign produced two purchase-required promotions with December validity.
Those results were printed without codes and were NOT saved to a database or
published. This observation is not a hard-coded count or a continuing guarantee.

## Storage, failures and manual administration

Migration 202612210005_sponsor_offers.sql adds separate sponsor_control,
sponsor_offers and sponsor_runs tables and scoped RPCs. It is additive and has
NOT been applied. No existing listings, auth or votes are mutated.

A reliable full snapshot upserts stable hashed sponsor term IDs, updates changed
terms, retires missing offers and suppresses expired offers. A valid empty
campaign retires all cards. A blank page, malformed/partial offer, unrecognized
renderer, denied fetch or network failure is a failed snapshot: old records
remain private history, public cards are hidden, and the link-only fallback
remains. Failed/absent fetches never count as a verified empty campaign.

Each snapshot is public for at most 30 hours, regardless of whether the sponsor
states an expiry. SQL RLS and shared server/client visibility enforce the cap,
start dates, offer expiry and healthy-source status. An open page rechecks local
time every minute. A refresh of the page obtains new source health; a browser tab
already open when a later server job fails cannot receive that failure instantly.
Its cards still expire at the original 30-hour cap (and offer expiry).

/admin/sponsor reuses verified individual admin auth, with role checks on every
read/action and database RPC. Admins can refresh, hide immediately, inspect
history/errors, or save an authorized complete manual snapshot after checking
the official page/sponsor authorization. Missing manual entries retire old ones;
[] confirms no deals. A private verification note and confirmation are required.
Manual mode pauses automatic replacement until explicitly resumed. Manual
snapshots also last at most 30 hours; there is no permanent unchecked override.

Manual JSON schema (synthetic example; not seeded):

    [{
      "id": "stable-sponsor-offer-reference",
      "title": "Exact verified title",
      "terms": "Exact advertised price or discount and required purchase",
      "conditions": "Exact qualifying conditions and stated date wording",
      "valid_from": null,
      "valid_until": null
    }]

Use ISO timestamps with offsets when dates are known. No code field or other
extra fields are accepted. Never paste credentials or private communications
into public terms.

## Owner setup; no activation performed

1. Apply prior migrations and 202612210005 to a disposable local Supabase database.
   Run supabase/tests/sponsor_offers.sql there. The local PGlite harness now executes these SQL checks; real Supabase/provider staging is still required.
2. Obtain/document sponsor approval for scheduled public reads and redistribution.
   Set sponsor_control.access_approved=true and permission_note via a trusted
   owner connection. Set enabled=true only for an authorized rollout.
3. Generate independent SPONSOR_DB_TOKEN and SPONSOR_CRON_SECRET. Set these only
   on the existing server; store the DB token's SHA-256 hex in
   sponsor_control.token_sha256. No service-role key is required.
   Set SPONSOR_SYNC_ENABLED=true only after local validation and rollout approval.
   Both server and database gates default off.
4. The protected POST /api/sponsors/chef-on-call/refresh accepts only the cron
   bearer secret. It ignores arbitrary request bodies/URLs and returns counts,
   not payloads or secrets. Admin refresh uses the same source/snapshot pipeline.
5. Reuse existing Supabase Cron/pg_net/Vault if available. Confirm the deployment
   supports a 60-second handler. In Vault set watsforfree_sponsor_endpoint to
   https://WATSFORFREE.ca/api/sponsors/chef-on-call/refresh and
   watsforfree_sponsor_cron_secret to the cron secret. Run the separate owner-only
   supabase/activation/sponsor_daily_schedule.sql after an authorized rollout.
   It installs hourly ticks gated at 06:15 America/Toronto, with one completed
   Toronto date key per day. This activation is outside automatic migrations.
6. A five-minute global lease and fencing token prevent overlapping/stale commits.
   Job keys deduplicate completed runs and allow at most three failed attempts;
   manual UUIDs deduplicate form retries. Requests are throttled for ten minutes
   after a claim; failures wait at least one hour and respect Retry-After.
7. No authorized sponsor webhook/update-notification contract was found or
   configured. There is no pretend webhook connector. Normal changes can take
   up to approximately 24 hours to appear; failed checks/backoff may take longer,
   with cards hidden. Admins can refresh on demand. Add notifications only after
   receiving an actual authorized provider contract and authentication details.

To pause, set SPONSOR_SYNC_ENABLED=false and use the non-destructive pause script;
unschedule watsforfree-sponsor-daily if enabled. History is preserved.

## Verification

Commands: npm run test:sponsor; npm run sponsor:dry-run -- --fixtures;
npm run sponsor:dry-run -- --live. The dry-run CLI has no database import,
environment loading or write mode. It holds a local lock and never prints codes.
The --files page.html renderer.js mode supports saved public-source inspection.

Fixtures test two offers becoming one, changed terms, new/expired/future offers,
reliable empty versus failed source, stale data, unsupported code/blank fields,
no copied codes, manual validation and overlap/duplicate/manual-mode fetch guards.
The separate local-only preview /sponsor?scenario=two|one|empty|failed in
tests/map-preview supports rendered block/feed/fallback checks with fake data.
Production routes never import these fixtures.

Observed checks: the final suite contains 49 unit/fixture tests (seven sponsor tests); TypeScript
and production build passed; lint has only the existing Navbar image warning.
Rendered HTML for two/one/empty/failed scenarios contained respectively 2/1/0/0
sponsor cards before the community heading, with no map/filter/vote controls
inside the sponsor wrapper and the official fallback link in every case.
/login rendered the unconfigured fallback, /admin/sponsor denied unauthenticated
access, and the disabled refresh endpoint returned 503. The Playwright suite now uses an isolated headless browser and verifies styled sponsor separation, mobile controls, recurring-feed order, and every fallback case. It does not read personal browser profiles.

Database RLS and lease/admin SQL checks now run in isolated PGlite PostgreSQL. Real simultaneous connections, GoTrue accounts and cron HTTP delivery still require staging. See review-fixes.md. No production writes, deployment, purchases, external accounts or scheduler activation ran.
