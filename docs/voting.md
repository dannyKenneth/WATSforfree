# Community voting

Voting is only for public, verified, unexpired **Free** food, merch and supplies
records. PWYC, Other, sponsor ads, private states, cancelled/unavailable, expired,
and exhausted recurring records cannot receive votes. Upcoming published Free
offers qualify; the vote is feedback, never evidence of current availability.
The existing recurring-first/time ordering is unchanged.

`202612210003_community_votes.sql` is additive and has not been applied. It creates
a private vote table with `(listing_id,user_id)` primary key and a -1/+1 check,
plus guarded eligibility, summary and setter functions. No service-role key or
new service is required. The non-destructive rollback script revokes RPC access
without deleting votes; restore its EXECUTE grants to resume after app rollback.

Identity comes from verified Supabase Auth on the server and `auth.uid()` inside
the database; the setter accepts only listing ID and the desired -1/0/+1 value.
Zero deletes that account's vote. Repeated explicit values are idempotent; switching
replaces the same row. A listing-row lock serializes vote writes and moderation;
eligibility is rechecked with the clock after acquiring the lock, so an old open
page cannot vote on an unpublished/expired listing. No cached counters are used.
Scores are sums of the unique rows. Account deletion cascades to its private votes.

The database eligibility resolver also checks recurring schedules, exclusions,
closures, overnight intervals and Toronto DST. It matches the application's
finite 3,660-date search/earlier autumn instance/nonexistent spring skip behavior.
Public read/action paths first apply the existing shared visibility resolver;
the RPC independently checks eligibility for direct callers. SQL/RLS parity still
needs the local database integration test described below.

No anonymous or authenticated account can select vote rows directly. Summary RPCs
expose listing ID, total score and only the calling account's vote (0 for guests).
Server DTOs expose score, ownVote and signedIn, with no voter identities, account
IDs, names, emails or voter lists. Summary reads are batched by 200 IDs. Missing
migrations/read errors display Voting temporarily unavailable instead of a fake 0.

Cards and details share VoteControl, populated server-side. Controls have selected
states, aria-pressed, descriptive labels, live status/errors, explicit removal,
visible focus and 44px minimum targets. Requests are gated locally with an immediate
in-flight lock; the UI waits for confirmation, so rejected writes preserve the old
score/selection rather than requiring an optimistic rollback. Fresh server props
and router refresh reconcile card/detail state; other open tabs need refresh.

Guests see the score and a sign-in link returning to `/listings/{UUID}`. Login,
signup, email confirmation and confirmation-error retry preserve this restricted
return target. Server validation allows only a canonical listing UUID path, with
`/listings` fallback; external/protocol-relative/arbitrary destinations are ignored.
It does not attempt to return to a vanished/unpublished listing's old public data.

## Verification

Run `npm run test:votes`, `npm run test:listings` and `npm run test:submissions`.
Vote unit tests exercise authentication, category/pricing/state eligibility, explicit
repeat/switch/remove intents, two accounts, concurrent repeat commands, reopening a
fake repository session, safe return URLs and rejected-write state preservation.
The fake store tests command semantics, **not** PostgreSQL concurrency or real
account/refresh persistence.

On a disposable local Supabase instance, apply the migrations then run
`supabase/tests/community_votes.sql` as the local database owner. It uses synthetic
accounts in a rolled-back transaction to check real uniqueness, switching/removal,
two-account state, fresh summary reads, voter privacy and unpublished/expired/guest
rejection. For real concurrency, open two local database connections with the same
authenticated test UUID: begin a transaction and call set_community_vote(...,1)
in A without committing, call the same function in B, then commit A. B must wait,
then report one row/score 1. Repeat with different accounts (one row per account),
and with moderation unpublishing while a vote waits (vote must reject). Finish by
signing in with each test account in a browser and checking cards, detail, refresh,
selected arrow removal, rapid clicks, stale-session errors and safe login returns.

The SQL test now executes through npm run test:database in isolated PGlite PostgreSQL. The connected signed-submission test also verifies votes for two accounts and own-vote state after reloading a serialized database. Minimal Auth scaffolding is used; real authenticated browser persistence and multi-connection races remain staging checks. See review-fixes.md. No production data or deployment is changed.
