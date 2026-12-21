# Login map

Production `/login` retains the existing sign-in form and uses CommunityBrowser
and CommunityFeed to show the shared filters, map, and matching list, in that
order. Auth actions and redirects are unchanged. No location request is made.
The provider remains Leaflet with attributed OpenStreetMap tiles; no new package,
API key, paid service, migration or database write is needed in this phase.

Food + Free is the default, as requested for this map phase. Merch and supplies,
and Free plus Pay what you can, are explicit shared filter choices. This updates
the earlier plan that had no default price filtering. Sponsors/Other never enter
the community DTO. Server publication rules still apply before any map filtering.
Upcoming public posts can appear with dashed pins and Upcoming labels. Map and
cards share the exact filtered collection; a post without verified coordinates
appears only in the list, with its location note. The server pages through results
instead of silently limiting the map to the first Supabase page.

Initial and reset bounds cover both campuses, independently of loaded pins. No
viewport coordinate is ever assigned to a listing. Single venue positions use
their exact verified coordinates. Screen-distance clusters aggregate nearby venues
below zoom 17. Clicking clusters zooms in; posts at identical coordinates retain
a chooser at every zoom level. Single pins navigate to `/listings/{UUID}` directly;
chooser entries link to those same stable detail URLs. Leaflet tooltips/popups
use textContent for listing content rather than interpolated HTML.

Wheel zoom is disabled. Touch drag/pinch starts disabled so swipes scroll the page;
an explicit pressed-state button toggles interaction. Zoom buttons are 44px, map
keyboard arrow navigation is retained, markers are keyboard operable, and reset,
skip-to-list, campus, category and offer controls have visible focus indicators.
The list is the equivalent non-map interface. Tile/map failures leave it usable.
Filter changes do not recreate the map or reset its viewport. A ResizeObserver
keeps the canvas sized after viewport changes. Desktop height is 400px, mobile
340px. Existing expiry timers remove ended posts; refresh loads new publications.

## Local fixture preview (separate Next application)

Run `npm run preview:map` from the repository root, then open
`http://127.0.0.1:3001`. This uses the installed Next/Leaflet packages and actual
CommunityFeed/CommunityMap/CommunityCard and AuthForm components. It does not read
or seed Supabase. Its detail route uses the same public visibility resolver over
synthetic rows. All offers are labeled fixtures. Production app routes never import
tests/fixtures, and no production fixture flag is added. Do not deploy this test app.
Preview sign-in is for layout verification only; do not submit real credentials.

At 1440px and 390px (and on a touch device):

1. Confirm Waterloo and Laurier both fit the initial viewport; zoom/pan and reset.
2. Zoom into Laurier until individual pins separate. Click Fixture Laurier meal;
   confirm its internal detail page, then return using the fixture back link.
3. Open the Waterloo shared-venue marker and choose either lunch or snacks.
4. Change campus/category and include PWYC; compare the pin posts with the list.
5. Confirm upcoming food has a dashed pin and Upcoming text. Unknown coordinates
   stay in the list without a pin; Hidden draft and Expired fixture appear nowhere.
6. Test keyboard focus, Enter on markers, chooser links, skip link, and mobile
   page scroll before/after enabling/stopping touch interaction.

Automated fixtures cover the bounds, venue grouping/clustering, shared filter
intersections, stable detail link resolution, unknown/unverified locations and
hidden/expired posts: `npm run test:listings`.

This environment's browser-access host is unavailable. HTTP preview/detail rendering
and pure fixture tests are checked; the fixture draft detail URL returns 404 and
hidden draft/expired titles are absent from the preview HTML. A real pin click, chooser interactions,
rendered desktop/mobile bounds, touch gestures and keyboard behavior have **not**
been browser-verified. The checklist above is intentionally recorded as outstanding,
not claimed as a passing browser test.
