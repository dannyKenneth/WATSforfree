# Listing foundation

No migrations or fixtures have been applied to a remote database. No ingestion,
Typeform, sponsor synchronization, voting, or scheduler service is included.

## Local setup

Use an existing local Supabase instance and its URL/publishable key in .env.local.
Apply `supabase/migrations/202612210001_listing_foundation.sql` with your local
database migration workflow. There is no automatic migration or seed on startup.
Without configuration or this migration, the UI shows an unavailable state.
The old JSON dataset remains untouched, but is no longer the browsing data source.
No existing Auth objects or policies are changed.

The migration creates community_listings, community_listing_private, a public-query index,
a source-identity uniqueness index, and an immutable ID/slug trigger. No existing tables
are renamed or dropped. `supabase/rollback/202612210001_pause_listing_foundation.sql`
pauses access and archives the two new tables by renaming them, preserving rows
and policies. Roll application code back as well. Restore original names and the
public SELECT grant to resume; do not rerun the creation migration over archived objects.

## Model and publishing contract

Category is food/merch/supplies; price refers to the **advertised item**, not event
admission. Only verified Free or Pay what you can records without a required
purchase or paid ticket qualify for publication. Discounts, coupons, fixed prices,
BOGO and free-with-purchase must be marked other or left pending, never marked
free merely because admission is free. An administrator must check source evidence
before marking verified. Unclear pricing stays pending. No write endpoint exists
in this phase; future admin tools must use the same contract and database constraints.

Public URLs are `/listings/{immutable UUID}`. Slugs are also unique and immutable.
Do not recycle IDs or slugs for a different offer. Unpublish or cancel instead.
`/login` now has the existing login form, then map, then cards. `/listings` retains
its existing sign-in requirement. Details are public only when the same visibility
rules admit the record. Draft/pending/rejected/unpublished/cancelled/expired and
unverified rows are hidden, including from authenticated accounts and direct UUID
queries. RLS is the first boundary; the server filters again and constructs a public
allowlist DTO. Private notes, submitter data, raw evidence and provenance live in a
separate table with no anon/authenticated grants or policies. Store only necessary
evidence excerpts, their source and capture time; do not copy entire social profiles.

## Time, recurrence and availability

One-offs use starts_at/ends_at. For a series these bound the whole series; expiry
can end visibility sooner. All are timestamptz. `event_timezone` is constrained to
America/Toronto. Recurrence JSON uses local ISO start_date/end_date (inclusive),
HH:mm start_time/end_time, frequency daily/weekdays/weekly/custom, weekdays (Sunday
0 through Saturday 6 for weekly/custom), excluded_dates, and inclusive closures
with start/end dates. Arrays must be present, even when empty. end_time <= start_time
means overnight. An overnight occurrence touching a closed date is suppressed.

Example (synthetic, not an assertion about an organizer):

```json
{"frequency":"weekdays","start_date":"2027-01-11","end_date":"2027-04-30","start_time":"10:30","end_time":"14:00","excluded_dates":["2027-02-15"],"closures":[]}
```

The resolver skips nonexistent spring wall times and chooses the earlier autumn
instance when wall time repeats. It searches at most 3,660 dates and fails closed
on malformed/exhausted schedules. This modern Toronto resolver supports the current
UTC-4/UTC-5 rules, not arbitrary historical timezones. Current-term recurring offers
rank first; future one-offs show Upcoming. Availability unknown never says Available
now. Unavailable offers are hidden. The map phase adds shared category/campus controls and permits labeled upcoming
pins with verified coordinates; see map-verification.md for current defaults. No invented
campus fallback pins are used. Client timers remove ended occurrences; refresh fetches
the next occurrence and new publication states. Publication changes are authoritative
on each server request; open browser snapshots are not realtime subscriptions.

The Bomber is deliberately **not seeded**: its current program schedule and exceptions
were not reverified during this phase. Verify the official program and venue pages
before creating a pending candidate; only publish after review. Kitchen hours alone
are not evidence of PWYC meal availability. Tests use synthetic offers instead.

## Verification

`npm run test:listings` runs local fixtures, visibility/detail-ID contracts, privacy,
pricing eligibility, filters, expiry, exceptions/closures, overnight recurrence and
both DST transitions. Fixtures are under tests/ and cannot be enabled by an app flag.
`supabase/tests/listing_visibility.sql` tests direct draft-ID reads and private table
permissions for local database roles in a rolled-back transaction. Run only against
a disposable local Supabase database. The SQL suite also runs automatically against isolated PGlite PostgreSQL with minimal Auth scaffolding via npm run test:database. Migration 006 aligns raw RLS recurrence visibility and protects private provider IDs; see review-fixes.md. Real Supabase/Auth staging remains a separate release check.
