import type { PublicListing } from './community.ts';

// Viewport only: these bounds never supply coordinates for listings.
export const CAMPUS_BOUNDS: [[number, number], [number, number]] = [
  [43.460, -80.558], [43.483, -80.515],
];
export type MapFilters = { category: string; campus: string; pricing: 'free' | 'all' };
export const DEFAULT_MAP_FILTERS: MapFilters = { category: 'food', campus: 'all', pricing: 'free' };

export function mapFeedListings(rows: PublicListing[], filters: MapFilters, now: number) {
  return rows.filter(row => Date.parse(row.nextEnd) > now
    && (filters.category === 'all' || row.category === filters.category)
    && (filters.campus === 'all' || row.campus === filters.campus)
    && (filters.pricing === 'all' || row.pricing === 'Free'))
    .map(row => row.availability === 'Upcoming' && Date.parse(row.nextStart) <= now
      ? {...row, availability: 'Availability unconfirmed' as const} : row);
}
export type Venue = { latitude: number; longitude: number; listings: PublicListing[] };
export function groupVenues(rows: PublicListing[], now: number): Venue[] {
  const venues = new Map<string, Venue>();
  for (const row of rows) {
    const c = row.coordinates;
    if (!c || !row.location.trim() || !row.address.trim() || Date.parse(row.nextEnd) <= now
      || !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)
      || Math.abs(c.latitude) > 90 || Math.abs(c.longitude) > 180) continue;
    const key = `${c.latitude},${c.longitude}`;
    const venue = venues.get(key) ?? { ...c, listings: [] };
    venue.listings.push(row);
    venues.set(key, venue);
  }
  return [...venues.values()];
}
// Clustering uses projected screen distance, not rounded geographic coordinates.
// A cluster is an aggregate, never an asserted venue position. At close zoom,
// exact venues separate; posts sharing identical coordinates stay a chooser.
export function clusterVenues(venues: Venue[], project: (v: Venue) => {x:number;y:number}, zoom: number) {
  if (zoom >= 17) return venues.map(v => [v]);
  const points = venues.map(project);
  const parents = venues.map((_, i) => i);
  function root(i:number):number { return parents[i]===i ? i : (parents[i]=root(parents[i])); }
  for (let i=0;i<points.length;i++) for (let j=i+1;j<points.length;j++) {
    if (Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y) < 56) parents[root(j)] = root(i);
  }
  const groups = new Map<number, Venue[]>();
  venues.forEach((v,i) => { const key=root(i); groups.set(key,[...(groups.get(key)??[]),v]); });
  return [...groups.values()];
}
export function listingHref(listing: Pick<PublicListing,'id'>) { return `/listings/${listing.id}`; }
