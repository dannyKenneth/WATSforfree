# Daily community imports — disabled until owner activation

## Daily refresh and automatic removal

`vercel.json` now declares a daily GET request to `/api/imports/daily` at 11:00
UTC (06:00 Toronto in winter, 07:00 in summer). The job runs on the production
deployment after deployment and configuration; adding this file does not activate
any source or database. Vercel supplies `Authorization: Bearer <CRON_SECRET>`.
The existing POST route continues to accept only `IMPORTS_CRON_SECRET` for the
alternative Supabase scheduler. Configure one scheduler, not both.

Both routes require `IMPORTS_ENABLED=true`. Apply migration
`202612230007_listing_expiry.sql` after 001–006 and configure the existing
`IMPORTS_DB_TOKEN` and database gate. Each invocation first marks published rows
`expired` when `ends_at` or `expires_at` has passed. This happens before source
fetches and even on a repeated daily job, so fetch failures do not block cleanup.
Expired rows are removed from public queries immediately by existing RLS; open
feeds also hide ended occurrences on their minute timer. Cleanup preserves
moderation history, deduplication records and votes rather than breaking their
database references. Ongoing recurring programs keep their future occurrences.

The importer rechecks configured sources, adds eligible offers without duplicates,
refreshes unchanged offers, and queues changed/unclear offers for review. A failed
source does not delete its still-current offers. Failed fetches and unavailable
storage produce HTTP 503 so scheduler monitoring can distinguish failures from
successful updates. Missing enabled sources return `unconfigured` (HTTP 503),
after expiry cleanup, without claiming a successful daily import. Daily job keys
prevent duplicate imports if schedulers overlap.

Google, Instagram and LinkedIn are still discovery channels, not connected
automatic search APIs. The research notes in `free-stuff-leads-2026-12-23.md` do
not enable scraping or publication. A search/API integration and verified source
configuration are still required to discover new social/search results daily.

For the Vercel deployment at watsforfree.ca, set `CRON_SECRET`,
`IMPORTS_ENABLED=true`, `IMPORTS_DB_TOKEN` and the Supabase public configuration
in production, apply the migrations and enable approved source records, then
redeploy. Check `/admin/imports` and the hosting scheduler's run history after an
authenticated test request. No production configuration or activation was
performed from this workspace.

This phase does not deploy, run production imports, enable a scheduler, buy credits,
apply migrations or seed public offers. It reuses Next.js and Supabase. The regular
feed remains honestly empty unless a real eligible listing is published. Existing
recurring-first/time sorting, public visibility, expiry and cancelled-state filters
remain authoritative. No sponsor offers are imported.

## Source inspection, December 21, 2026

| Source | Actual access/connector status |
| --- | --- |
| [wat2do.ca](https://wat2do.ca) | Public homepage is a JS shell with WebSite metadata, not an Event feed. Its declared sitemap lists top-level pages, not an event feed. No documented/permitted export was found in this inspection. **Manual leads only**, not a working scraper/feed connector. |
| [Wat2Do robots](https://wat2do.ca/robots.txt) | Allows public pages but explicitly disallows `/api/`. No internal API was called or reverse-engineered. robots permission is not a republication license. Ask Wat2Do for a documented feed and reuse permission; do not silently substitute wat2do.io or scrape an internal API. |
| Google, Instagram, LinkedIn, Facebook | **Manual discovery channels**, not connected APIs. No API credit/token/account/login scraping is included. Search results and social posts do not confirm an offer. Admins can add the public URL and occurrence hint, then verify official organizer evidence. |
| Approved organizer/campus pages | Working generic HTML JSON-LD Event and JSON Event-feed adapters, fixture-tested. A live WUSA Event page was parsed locally as a held candidate; its JSON-LD did not itself confirm the free item or an allowlisted organizer. Only exact owner-registered pages with documented permission can be scheduled. No live feed is configured. |
| [WUSA PWYC program](https://wusa.ca/services/student-supports/pwyc/) | **Working read-only page parser**, exercised live locally. It produces a review lead, not an auto-published listing. |

The [Bomber venue page](https://wusa.ca/services/food-retail/the-bomber/) links to
the specific WUSA program page. That program states weekdays from 10:30am, excluding
holidays, while quantities last; UW undergraduates need a WatCard. It says the
program is unavailable December 12–January 10 and continues Winter 2027. Kitchen
hours are different and are not a meal-service end time. Neither a complete closing
time nor a complete term end is confirmed, so the parser never fabricates them.
The resulting candidate is held as **Pay what you can**, never Free, with unknown
coordinates and availability. An admin must verify the full schedule/exceptions
before publishing. A changed page that no longer supports those facts fails closed.

Public discovery also found official leads for manual verification:
[First Day Bites](https://wusa.ca/event/first-day-bites/),
[Laurier/Luther Weekly Distro](https://luther.wlu.ca/current-students/student-life/distro.html),
and [Laurier's international welcome breakfast](https://events.wlu.ca/2027/jan/international-student-welcome-breakfast-waterloo.html).
These are not seeded as published posts. Recheck eligibility, complete intervals,
current closures, exact venue and reuse permission. Search snippets and unrelated
social/aggregator results were not copied into verified listings. A merchandise
search also surfaced a purchase-conditioned W Store promotion; it is ineligible
for this community pipeline rather than a free-merch listing.

## Adapters and publication contract

`lib/imports/core.ts` parses JSON-LD Event objects (`@graph`/ItemList supported)
or a permitted JSON array of the same Event shape. Feed support is a defined,
implemented contract, not a claim that Wat2Do offers that contract. Required for
automatic publication: exact ISO start/end timestamps with offsets; named organizer
on the source allowlist; explicit no-purchase confirmation; named venue with structured street/locality address in
Waterloo or Kitchener; explicit free advertised food/merch/supplies or PWYC wording;
approved access and publication permission; an official same-host event URL.

Admission `offers.price=0` alone does **not** establish free food or merch.
“Refreshments available”, free entry, vague giveaways, missing times and multiple
categories are held. Discounts, coupons, BOGO, paid tickets, and required purchases
are skipped. Search/social/aggregator domains never auto-publish even if source
flags are accidentally marked official. Every original condition/RSVP/student-ID/
quantity restriction remains in the candidate description/price conditions.
Do not auto-extract eligibility from personal profiles or collect contacts.
Currency or conflicting price wording is held for review, including suggested
donations whose conditions cannot be established by the generic adapter.

Optional `recurrence` follows the existing model in listing-foundation.md, including
closures and exclusions; natural-language recurrence alone is not converted into an
invented schedule. Coordinates are optional: only explicit structured venue geo
within the local region is accepted; there is no campus-center fallback/geocoder.
Source pages are never recursively crawled, linked evidence is not fetched without
its own registered permission, and only a bounded evidence excerpt is retained.

`lib/imports/fetch.ts` implements a bounded HTTPS fetcher: pinned, validated public
IPv4 DNS resolution (no IP literals/private ranges), no redirects, 1 MB body and
8-second request limits, a declared bot user agent and robots checks on every page.
Missing/denied robots, login/403, rate limits and redirects stop that source rather
than trigger another route or bypass. Retry-After is retained (minimum one hour).
A declared crawl delay above one second requires a separately reviewed schedule.
There is no immediate retry loop. No CAPTCHA-solving, authenticated cookies or
hidden API requests are used. Permission must include automated access and reuse;
an Allow in robots.txt alone is insufficient for scheduled import approval.

## Deduplication, edits and failure behavior

Observations are keyed by registered source, source-record hash and exact occurrence
hash. Canonical URLs remove fragments/tracking fields and reject credential-bearing
URLs. Identity also includes occurrence, category and title. Identical reruns merge
provenance/refresh last checked, not public rows. Probable cross-source matches compare
organizer, exact venue/address, start/end and category/recurrence; these are held for
comparison, not blindly merged. A reused source ID with a different occurrence is
held as a distinct candidate, preserving recurring dates.

Import SQL repeats those checks transactionally, including matches against existing
non-imported listings. It protects queue rejections/review revisions and listing
moderation versions. Changed source details queue review while retaining the prior
verified public state until its known expiry. Deliberate human fields are not
overwritten. Confirmed cancellation (schema.org EventCancelled), or explicit newly
ineligible pricing from the original approved official source, hides that exact
tracked listing without rewriting the admin's details. An unmatched cancellation
is held; a failed fetch or an absent event is never a cancellation.

Failures leave public fields/last-checked timestamps untouched and mark source/items
stale for `/admin/imports`. Expiry and cancelled visibility are enforced by existing
server queries/RLS even if imports never run again. Admin review clears stale flags;
subsequent deliberate edits/rejections remain protected. Staleness is review metadata,
not an invented assertion of present availability.

## Local read-only dry runs

```text
npm run test:imports
npm run imports:dry-run -- --fixtures
npm run imports:dry-run -- --live-wusa
npm run imports:dry-run -- --sources path/to/approved-manifest.json
```

The CLI never loads database code, .env or an apply mode. Synthetic fixtures are
explicitly labeled and never reach the regular feed. The live WUSA mode is a
user-authorized one-off public inspection, not ongoing permission/republication
approval. A local lock file blocks overlapping live dry runs and is removed on exit;
after an interrupted process, verify it has stopped before deleting the lock file.
Do not log environment variables or full response bodies.

Observed live result on December 21, 2026: **0 publish, 1 hold, 0 merges/skips,
0 failures** — Bomber PWYC held for incomplete interval/term and winter closure.
The initial page-parser attempt reported source_changed because scripts obscured
the text; removing head/script/style content corrected it. No verification was
claimed on the failed attempt. A second live read of WUSA First Day Bites also yielded 0 publish / 1 hold: the Event JSON-LD alone lacked sufficient free-item/organizer evidence and publication permission. Wat2Do/social sources produced no automatic offers.

An approved manifest is an array with `id`, `url`, `kind` (jsonld/verified-json/bomber),
`enabled`, `access_approved`, `publish_approved`, `official`, `permission_note`, and
`organizers` (exact names). Flags in a local dry-run manifest do not enable database
sources or publish anything. Social/aggregator flags still cannot turn a lead into
verified evidence. Max three exact pages per run bounds the existing function budget;
larger configurations are rejected, not silently starved.

## Owner activation using existing infrastructure

1. Validate locally and apply `202612210004_daily_imports.sql` after the previous
   migrations. It adds private source registry, run/lease, item and observation
   tables, two scoped RPCs, admin diagnostics policies and review-flag triggers.
   It seeds **disabled manual source entries**, not public listings. No service-role
   key is needed. No migration has been applied by this implementation.
2. Generate independent `IMPORTS_DB_TOKEN` and `IMPORTS_CRON_SECRET`. Set them only
   on the existing server. Store the SHA-256 hex digest of the DB token in
   `public.import_control.token_sha256` using a trusted owner connection. Do not
   put raw tokens in source URLs, repo files, client props or cron SQL text.
3. For each source, obtain/document its automated-access and reuse permission in
   `import_sources.permission_note`; register the exact final URL and parser kind,
   allowed organizer names, then explicitly enable access. Publication requires
   separate `official=true` and `publish_approved=true`. Keep all social/Wat2Do
   discovery entries manual until an approved path exists. Do not fabricate a feed
   URL or enable a source just because the fixture parser works.
4. After approved local validation and a separately authorized rollout, set
   `IMPORTS_ENABLED=true` and `import_control.enabled=true`. The server stays
   disabled until **both** gates and the token are configured. With no verified
   candidates it returns an empty outcome rather than creating fake posts.
5. `/admin/imports` lets existing verified admins submit source leads without
   fetching them, inspect run/stale-source metrics, or manually run approved sources.
   Manual request IDs deduplicate double submissions. All reads/actions use existing
   admin auth and database checks; public callers cannot run imports or add leads.
6. For the daily schedule, use the existing Supabase Cron/pg_net/Vault facilities;
   no new paid service is introduced. Confirm these extensions already exist and
   the existing deployment supports a 60-second endpoint before enabling. Store
   `https://WATSFORFREE.ca/api/imports/daily` in Vault as
   `watsforfree_import_endpoint` and the cron secret as
   `watsforfree_import_cron_secret`. The endpoint only accepts authenticated POSTs;
   request bodies cannot supply arbitrary source URLs or candidate fields.
7. Only after owner approval, run the separate
   `supabase/activation/daily_import_schedule.sql`. It installs hourly UTC ticks
   gated at **06:00 America/Toronto**, without changing database timezone. A completed
   Toronto date key prevents further fetches that day; failed/abandoned runs can retry
   up to three attempts, subject to per-source backoff. Cron setup is not in an
   automatically applied migration and has not been activated here.

The scoped RPC takes a global row lease for ten minutes, deduplicates job keys and
checks a fresh fencing token on commit. Overlap returns overlap; completed keys
return duplicate. Old/timed-out workers cannot commit after another worker has
claimed the lease. Source writes, provenance and completion metrics are atomic.
On crashes, wait for lease expiry before retrying; do not reset production tables.

Metrics include publish/hold/merge/skip/cancel/failure counts, attempts, source error
codes and run timestamps. They contain no payloads, contacts, credentials or raw
exception strings. Supabase Cron also records tick/job history. See official
[Cron](https://supabase.com/docs/guides/cron) and
[scheduling/Vault](https://supabase.com/docs/guides/functions/schedule-functions)
documentation. Review hosting/database log settings so authorization headers and
RPC credentials are not collected by external observability tools.

To pause, set IMPORTS_ENABLED=false and run the non-destructive rollback script;
unschedule the named cron job through Cron if it was activated. Data/provenance and
known listing expiry remain intact. Do not drop/reset production data.

## Verification limits

Fixtures cover JSON-LD parsing, vague/paid/nonlocal rejection, duplicates across
sources, human review protection, cancellation versus failure, recurring closures,
expiry, stable retries, robots, SSRF address checks and Toronto date keys. Local
HTTP verifies disabled/unauthorized entry points. The live WUSA read-only run above
and the held WUSA Event-page inspection are the only live connector runs claimed; no automated Wat2Do/search/social connector
is represented as working.

The transactional SQL checks now execute in isolated PGlite PostgreSQL with minimal Auth scaffolding. This covers job leases, deduplication and protected state; real competing connections and scheduled HTTP delivery still require staging. Migration 006 and review-fixes.md describe the current privacy, candidate-resolution and recurrence fixes. Source permissions and provider configuration remain owner setup; no production import or activation ran.
