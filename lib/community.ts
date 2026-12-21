// Pure visibility/scheduling rules shared by server queries and local tests.
export const TIMEZONE = 'America/Toronto';
export type Recurrence = {
  frequency: 'daily' | 'weekdays' | 'weekly' | 'custom';
  weekdays?: number[]; // Sunday=0. Required for weekly/custom.
  start_date: string;
  end_date: string;
  start_time: string; // HH:mm, Toronto wall time
  end_time: string; // <= start_time means the following day
  excluded_dates: string[];
  closures: { start: string; end: string }[]; // inclusive local dates
};
export interface CommunityListing {
  id: string; slug: string; title: string; summary: string; organizer: string;
  category: 'food' | 'merch' | 'supplies'; pricing_type: 'free' | 'pwyc' | 'other';
  price_conditions: string; requires_purchase: boolean; requires_paid_ticket: boolean;
  eligibility: string; campus: 'waterloo' | 'laurier' | 'community';
  location: string; venue_address: string; latitude: number | null; longitude: number | null;
  location_verified_at: string | null; starts_at: string; ends_at: string;
  event_timezone: string; recurrence: Recurrence | null;
  availability: 'available' | 'unavailable' | 'unknown'; availability_notes: string;
  expires_at: string; publication_status: string; verification_status: string;
  source_url: string; source_record_id: string | null; last_checked_at: string | null;
}
export interface PublicListing {
  id: string; slug: string; title: string; summary: string; organizer: string;
  category: CommunityListing['category']; pricing: 'Free' | 'Pay what you can';
  priceConditions: string; eligibility: string; campus: CommunityListing['campus'];
  location: string; address: string; coordinates: { latitude: number; longitude: number } | null;
  sourceUrl: string; lastChecked: string; availabilityNotes: string;
  availability: 'Available now' | 'Upcoming' | 'Availability unconfirmed';
  schedule: string; scheduleExceptions: string; nextStart: string; nextEnd: string; recurring: boolean; currentRecurring: boolean;
}
const localParts = new Intl.DateTimeFormat('en-CA', {timeZone: TIMEZONE, year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function localKey(date: Date) {
  const p = Object.fromEntries(localParts.formatToParts(date).map(v=>[v.type,v.value]));
  return {day:`${p.year}-${p.month}-${p.day}`, time:`${p.hour}:${p.minute}`};
}
function addDay(day: string) { return new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10); }
function validDay(day: unknown): day is string {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
}
export function validRecurrence(r: Recurrence) {
  return validDay(r.start_date) && validDay(r.end_date) && r.start_date <= r.end_date
    && ['daily','weekdays','weekly','custom'].includes(r.frequency)
    && [r.start_time,r.end_time].every(t=>typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t))
    && Array.isArray(r.excluded_dates) && r.excluded_dates.every(validDay)
    && Array.isArray(r.closures) && r.closures.every(c=>c && validDay(c.start)&&validDay(c.end)&&c.start<=c.end)
    && (r.weekdays===undefined || (Array.isArray(r.weekdays)&&r.weekdays.every(d=>Number.isInteger(d)&&d>=0&&d<=6)))
    && (!['weekly','custom'].includes(r.frequency) || (Array.isArray(r.weekdays)&&r.weekdays.length>0&&r.weekdays.every(d=>Number.isInteger(d)&&d>=0&&d<=6)));
}
// Round-trip both modern Toronto offsets: skip nonexistent spring times, and
// choose the earlier instance of ambiguous autumn times deterministically.
export function wallTime(day: string, time: string): Date | null {
  for (const offset of ['-04:00','-05:00']) {
    const candidate = new Date(`${day}T${time}:00${offset}`);
    const local = localKey(candidate);
    if (local.day===day && local.time===time) return candidate;
  }
  return null;
}
export function nextOccurrence(row: CommunityListing, now: Date) {
  const limit = Math.min(Date.parse(row.ends_at), Date.parse(row.expires_at));
  if (!Number.isFinite(limit) || limit <= now.getTime()) return null;
  if (!row.recurrence) {
    const start = new Date(row.starts_at), end = new Date(limit);
    return Number.isFinite(start.getTime()) && end > start ? { start, end } : null;
  }
  const r = row.recurrence;
  if (!validRecurrence(r)) return null;
  // Include yesterday for overnight occurrences. A finite ten-year lookahead
  // fails closed on implausible schedules instead of blocking a request.
  const yesterday = new Date(now.getTime()-86400000);
  let day = [r.start_date,localKey(yesterday).day].sort().at(-1)!;
  for (let count=0; count<3660 && day<=r.end_date; count++,day=addDay(day)) {
    const weekday = new Date(day+'T12:00:00Z').getUTCDay();
    if (r.frequency==='weekdays' && (weekday===0||weekday===6)) continue;
    if (['weekly','custom'].includes(r.frequency) && !r.weekdays!.includes(weekday)) continue;
    if (r.excluded_dates.includes(day) || r.closures.some(c=>day>=c.start&&day<=c.end)) continue;
    const endDay = r.end_time<=r.start_time ? addDay(day) : day;
    // A closure also suppresses an overnight offer crossing into that date.
    if (endDay!==day && (r.excluded_dates.includes(endDay)||r.closures.some(c=>endDay>=c.start&&endDay<=c.end))) continue;
    const start = wallTime(day,r.start_time), end = wallTime(endDay,r.end_time);
    if (start && start.getTime()>=limit) return null;
    if (start && end && start.getTime()>=Date.parse(row.starts_at) && end>start && end>now) {
      return {start,end:new Date(Math.min(end.getTime(),limit))};
    }
  }
  return null;
}
export function scheduleLabel(r: Recurrence | null) {
  if (!r) return 'One-off event';
  const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const label = r.frequency==='daily'?'Daily':r.frequency==='weekdays'?'Weekdays':r.frequency==='weekly'?'Weekly':'Schedule';
  const selected = r.weekdays?.map(d=>days[d]).join(', ');
  return `${label}${selected ? ` (${selected})`:''} · ${r.start_time}–${r.end_time} · ${r.start_date} to ${r.end_date} (Toronto)`;
}
export function publicListing(row: CommunityListing, now = new Date()): PublicListing | null {
  if (row.publication_status!=='published' || row.verification_status!=='verified' || !row.last_checked_at
    || !Number.isFinite(Date.parse(row.last_checked_at)) || Date.parse(row.last_checked_at)>now.getTime()
    || !['free','pwyc'].includes(row.pricing_type) || row.requires_purchase || row.requires_paid_ticket
    || row.availability==='unavailable' || row.event_timezone!==TIMEZONE
    || !['food','merch','supplies'].includes(row.category)
    || !['waterloo','laurier','community'].includes(row.campus)
    || !/^https?:\/\//.test(row.source_url)) return null;
  const occurrence = nextOccurrence(row,now);
  if (!occurrence) return null;
  const active=occurrence.start<=now;
  const coordinates = row.location_verified_at && Date.parse(row.location_verified_at)<=now.getTime()
    && row.location.trim() && row.venue_address.trim() && Number.isFinite(row.latitude) && Number.isFinite(row.longitude)
    && Math.abs(row.latitude!)<=90 && Math.abs(row.longitude!)<=180
    ? {latitude:row.latitude!,longitude:row.longitude!}:null;
  // Explicit allowlist. Private fields and raw database rows never cross this boundary.
  return { id:row.id, slug:row.slug, title:row.title, summary:row.summary, organizer:row.organizer,
    category:row.category,pricing:row.pricing_type==='free'?'Free':'Pay what you can',priceConditions:row.price_conditions,
    eligibility:row.eligibility,campus:row.campus,location:row.location,address:row.venue_address,coordinates,
    sourceUrl:row.source_url,lastChecked:row.last_checked_at,availabilityNotes:row.availability_notes,
    availability:!active?'Upcoming':row.availability==='available'?'Available now':'Availability unconfirmed',
    schedule:scheduleLabel(row.recurrence),scheduleExceptions:row.recurrence ? [...row.recurrence.excluded_dates.map(d=>`Except ${d}`),...row.recurrence.closures.map(c=>`Closed ${c.start} to ${c.end}`)].join("; ") : "",nextStart:occurrence.start.toISOString(),nextEnd:occurrence.end.toISOString(),
    recurring:!!row.recurrence,currentRecurring:!!row.recurrence && row.recurrence.start_date<=localKey(now).day && Date.parse(row.starts_at)<=now.getTime()};
}
export function visibleListings(rows: CommunityListing[], now = new Date()) {
  return rows.map(row=>publicListing(row,now)).filter((row): row is PublicListing=>row!==null)
    .sort((a,b)=>Number(b.currentRecurring)-Number(a.currentRecurring)||a.nextStart.localeCompare(b.nextStart)||a.id.localeCompare(b.id));
}
export function filterListings(rows: PublicListing[], category='all', campus='all') {
  return rows.filter(r=>(category==='all'||r.category===category)&&(campus==='all'||r.campus===campus));
}
export function mapListings(rows: PublicListing[], now=new Date()) {
  return rows.filter(r=>r.coordinates && r.category==='food' && Date.parse(r.nextStart)<=now.getTime() && Date.parse(r.nextEnd)>now.getTime());
}
export function findPublicListing(rows: CommunityListing[], id: string, now = new Date()) {
  return visibleListings(rows,now).find(row=>row.id===id)??null;
}
export function eventTime(value: string) {
  return new Intl.DateTimeFormat('en-CA',{timeZone:TIMEZONE, dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
}
