# Official submissions and moderation

No external account, form, plan, admin account, production data, or deployment has
been created/changed by this implementation. Apply and test migrations on a local
Supabase instance first. The Typeform link stays hidden until explicitly enabled.

## Configuration (server only)

Keep the existing NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
for the existing Supabase client. Do not add a service-role key or admin password.

| Name | Owner supplies |
| --- | --- |
| TYPEFORM_FORM_ID | ID of the existing official form |
| TYPEFORM_FORM_URL | HTTPS `https://form.typeform.com/to/FORM_ID` URL (or the owner's Typeform subdomain) |
| TYPEFORM_WEBHOOK_SECRET | Unique random signing secret configured on the Typeform webhook |
| TYPEFORM_INGEST_TOKEN | A different random token authorizing only the database ingestion RPC |
| TYPEFORM_FIELD_MAP | Optional JSON mapping the canonical refs below to actual field IDs or refs; defaults to `{}` |
| TYPEFORM_SUBMISSIONS_ENABLED | `true` only after a successful signed test delivery has reached the private inbox |

No TYPEFORM token or secret is NEXT_PUBLIC. The published form URL is intentionally
visible in the link. No Typeform API access token is needed by the running app.
Configuration must use the same Supabase project as the applied migration.

## Owner setup

1. Apply the foundation migration, then
   `supabase/migrations/202612210002_submission_moderation.sql` **locally** using
   the existing migration workflow. There is no automatic migration on startup.
2. Generate two independent high-entropy secrets with your normal secret manager.
   Put them in TYPEFORM_WEBHOOK_SECRET and TYPEFORM_INGEST_TOKEN. Never put them
   in a public form, field mapping, browser, commit, log, or support message.
3. Compute the SHA-256 hex digest of TYPEFORM_INGEST_TOKEN locally with an
   established library/secret-management tool. Store only the digest using the
   trusted database-owner connection (replace the digest placeholder):

   ```sql
   insert into public.listing_ingest_keys(provider,token_sha256)
   values ('typeform','REPLACE_WITH_64_CHARACTER_LOWERCASE_HEX_DIGEST')
   on conflict(provider) do update set token_sha256=excluded.token_sha256;
   ```

   The ingestion function cannot publish, edit, delete, read submissions, or grant
   roles. It can only insert a pending Typeform inbox record and return its ID.
4. Use an existing Supabase Auth account, or invite an individual using the existing
   Authentication dashboard invite workflow. After that person has accepted/signs
   in, a trusted database owner grants the first admin role by UUID:

   ```sql
   insert into public.listing_admins(user_id) values ('EXISTING_AUTH_USER_UUID')
   on conflict do nothing;
   ```

   There is no public role-grant route and no self-enrollment based on email,
   username, user metadata or SUPABASE_ADMIN_EMAIL. Revoke access by deleting that
   role row through the same trusted owner workflow. Never share a password.
5. In the **existing** Typeform account, create/configure the official form with
   the fields below and opening/closing copy: “Submissions are reviewed before
   they appear publicly. Share only the information needed to verify this offer.
   Optional contact details stay private and are used only for clarification.”
   Do not request a student number, account password, uploads, demographics, or
   an account identity. If webhook access is unavailable on the existing account,
   stop at local fixtures; no plan purchase is required or authorized here.
6. Set canonical field refs in the form definition, or map each actual question's
   immutable field ID/ref in TYPEFORM_FIELD_MAP, e.g.
   `{"title":"actual-question-id","organizer":"actual-group-id"}`.
   Fetch the definition in Typeform's own tooling/API if IDs are not shown in its
   editor; labels and question order are not used for mapping. Resolved mappings
   must be unique. Mapping configuration never includes a token or secret.
7. When the owner later authorizes a live rollout, configure a completed-response
   webhook at `https://WATSFORFREE.ca/api/webhooks/typeform` (or the authorized
   HTTPS test host). Set its signing secret to TYPEFORM_WEBHOOK_SECRET and enable
   only completed `form_response` events, not partial responses. This phase does
   **not** deploy that endpoint or create a public tunnel.
8. Use Typeform's webhook test/send feature with a complete synthetic response,
   or submit a clearly labeled test offer in the configured test form. Verify a
   200 receipt, one pending inbox row, and no public listing. Repeat the delivery
   and check the same form ID/response token has only one row. A metadata-only
   test without required answers will correctly return 400. Leave the public link
   disabled until this succeeds, then set TYPEFORM_SUBMISSIONS_ENABLED=true.
9. Sign in normally, visit `/admin`, verify provenance/conditions/location and
   either approve the synthetic offer in the local database or reject it. Confirm
   unpublish/cancel removes it on a fresh public request. Do not test by resetting
   or seeding a production database.

## Field contract

Required unless marked optional. The default canonical field refs are:

| Ref | Type / meaning |
| --- | --- |
| title | Short text, max 160 |
| organizer | Organizer/group, short text, max 160 |
| category | Single choice: Food, Merch, Supplies |
| campus | Single choice: University of Waterloo, Wilfrid Laurier University, Local community |
| venue | Exact venue/room name, max 240 |
| address | Venue address, max 400 |
| start_date, end_date | Date questions; first/last dates for a recurring offer |
| start_time, end_time | Short text HH:mm, 24-hour Toronto time; end must follow start |
| recurring_schedule | Optional long text describing weekdays, times, end date and closures, max 2000 |
| what_is_free | Advertised item/food, not just admission; max 3000 |
| pricing | Single choice Free, Pay what you can, Other, Not sure |
| conditions | Redemption/price conditions including RSVP, student ID, limits; say None if none, max 2000 |
| requires_purchase | Required yes/no: must someone buy anything else? |
| requires_paid_ticket | Required yes/no: is a paid ticket needed to claim the advertised item? |
| source_link | Public organizer/evidence URL, HTTP(S), max 2000 |
| private_contact | Optional clarification contact, max 254, never published |

Free admission with paid food/items does not qualify as a free offer. Other/unclear
pricing and purchase/ticket requirements may be submitted for review, but cannot
be approved without correcting and verifying eligibility. Intake never automatically
marks anything verified and never inserts a community listing.

## Security and workflow

The Node webhook caps the raw request at 64 KiB, verifies Typeform-Signature over
the original bytes before parsing JSON (HMAC SHA-256/base64, constant-time comparison),
accepts only the configured form/completed events, and normalizes whitelisted fields.
See [Typeform signature documentation](https://www.typeform.com/developers/webhooks/secure-your-webhooks/).
Unknown questions, hidden variables, tracking data and whole raw payloads are not
copied. Original normalized answers (minus duplicated contact) and minimal provenance
are retained privately; contact stays in the private inbox/private listing table.
Do not enable request-body or credential logging in hosting/database observability.

`form_id:form_response.token` is the unique delivery key, not the event ID. The
atomic insert-on-conflict never changes an existing review. Storage failures return
503 for retry; valid stored/duplicate deliveries return 200; invalid signatures 401;
malformed or mismapped submissions 400; oversized bodies 413; unconfigured intake
503. Responses do not contain submitted values, keys, private IDs or errors.

All `/admin` reads and every server action verify the current Supabase user and the
database role. RLS enforces admin reads and denies ordinary users access to inbox,
private notes, audit and role tables. The moderation RPC checks the role again and
atomically changes listing/queue state, private notes and audit. Per-record versions
reject stale reviews. `save` keeps new submissions pending and unpublishes existing
listings; approve confirms source, venue, dates, eligibility, pricing and optional
coordinates. Unknown coordinates stay null. A requested recurring schedule must be
converted to valid recurrence JSON or explicitly confirmed as a one-off. Rejection
requires an internal note. Existing listings and future `origin=import` inbox entries
use the same editor and eligibility checks; no importer is implemented here.

Queue defaults prioritize pending records; an All states view and 50-row pagination
provide access to reviewed/published items. Open public browser snapshots are not
realtime; fresh requests after unpublishing apply RLS and shared visibility rules.
Do not copy private contacts or notes into public summary/condition text.

The non-destructive rollback is
`supabase/rollback/202612210002_pause_moderation.sql`: it disables intake/actions
and admin reads without deleting inbox records, roles, audit, or listing data.
Remove the public link via TYPEFORM_SUBMISSIONS_ENABLED=false as well. Resume with
the corresponding policies/grants from the migration, not by recreating tables.

## Verification and limits

`npm run test:submissions` uses synthetic payloads and an in-memory store to check
valid/invalid/raw-byte signatures, malformed/oversized payloads, provider/form
mapping, stable retry identity, role denial, approval eligibility, and public
visibility before approval/after unpublishing. `npm run test:listings` covers the
existing feed/map visibility and scheduling. No fixture seed runs on app startup.

`supabase/tests/submission_moderation.sql` provides a rolled-back local integration
test for database deduplication, non-admin RPC denial, approval visibility and
unpublishing. A local Postgres/Supabase runtime is not available in this environment;
the SQL migration/role tests and a real signed Typeform-to-database delivery therefore
remain unexecuted. Passing fixture tests are not a claim that those integration
checks ran. No sponsors or votes are implemented in this phase.
