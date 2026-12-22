'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { eventTime, type PublicListing } from '@/lib/community';
import { CAMPUS_BOUNDS, clusterVenues, groupVenues, listingHref } from '@/lib/community-map';
import type { Map as LeafletMap, LayerGroup } from 'leaflet';
import './community-map.css';

export default function CommunityMap({listings, now}: {listings: PublicListing[]; now:number}) {
  const router = useRouter();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tileError, setTileError] = useState(false);
  const [touchInteraction, setTouchInteraction] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    import('leaflet').then(L => {
      if (cancelled || !container.current) return;
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      const map = L.map(container.current, {
        scrollWheelZoom:false, dragging:!coarse, touchZoom:false,
        doubleClickZoom:!coarse, keyboard:true, zoomControl:true,
      });
      mapRef.current = map;
      map.fitBounds(CAMPUS_BOUNDS, {padding:[24,24],maxZoom:14});
      const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom:19,
      });
      tiles.on('tileerror', () => { if (!cancelled) setTileError(true); });
      tiles.addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      observer = new ResizeObserver(() => map.invalidateSize({pan:false}));
      observer.observe(container.current);
      setReady(true);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true; observer?.disconnect(); mapRef.current?.remove();
      mapRef.current=null; layerRef.current=null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    if (touchInteraction || !coarse) map.dragging.enable(); else map.dragging.disable();
    if (touchInteraction) map.touchZoom.enable(); else map.touchZoom.disable();
  }, [touchInteraction, ready]);

  useEffect(() => {
    if (!ready) return;
    let cancelled=false;
    let redraw: (() => void) | undefined;
    const map=mapRef.current;
    const layer=layerRef.current;
    if (!map || !layer) return;
    import('leaflet').then(L => {
      if (cancelled) return;
      const venues=groupVenues(listings, now);
      redraw=() => {
        layer.clearLayers();
        const groups=clusterVenues(venues,v=>map.project([v.latitude,v.longitude],map.getZoom()),map.getZoom());
        for (const group of groups) {
          const posts=group.flatMap(v=>v.listings);
          const cluster=group.length>1;
          const single=!cluster && posts.length===1;
          const first=posts[0];
          const upcoming=Date.parse(first.nextStart)>now;
          const label=cluster ? `${posts.length} listings at ${group.length} nearby venues. Zoom in.`
            : single ? `${first.title}. ${first.pricing}. ${upcoming?'Upcoming. ':''}${eventTime(first.nextStart)}. ${first.location}. Open listing.`
            : `${posts.length} listings at this venue. Choose a listing.`;
          const content=cluster || !single ? String(posts.length)
            : `<img src="/map-icons/${first.category}.svg" width="24" height="24" alt="" aria-hidden="true">${first.pricing==='Pay what you can'?'<small class="community-price-badge">P</small>':''}`;
          const marker=L.marker([
            group.reduce((s,v)=>s+v.latitude,0)/group.length,
            group.reduce((s,v)=>s+v.longitude,0)/group.length,
          ], {keyboard:true,title:label,alt:label,icon:L.divIcon({
            className:`community-pin ${cluster?'community-cluster':''} ${single&&upcoming?'community-upcoming':''}`,
            html:`<span>${content}</span>`,iconSize:[44,44],iconAnchor:[22,22],
          })}).addTo(layer);
          marker.getElement()?.setAttribute('aria-label', label);
          if (single) marker.getElement()?.setAttribute('data-listing-id',first.id);
          const tooltip=document.createElement('span'); tooltip.textContent=label;
          marker.bindTooltip(tooltip);
          if (cluster) {
            marker.on('click',()=>map.fitBounds(group.map(v=>[v.latitude,v.longitude] as [number,number]),{padding:[48,48],maxZoom:17}));
          } else if (single) {
            marker.on('click',()=>router.push(listingHref(first)));
          } else {
            const popup=document.createElement('div');
            const heading=document.createElement('strong');heading.textContent='Choose a listing at this venue';popup.append(heading);
            const choices=document.createElement('ul');
            for (const post of posts) {
              const item=document.createElement('li');
              const link=document.createElement('a');link.href=listingHref(post);link.textContent=post.title;
              const info=document.createElement('p');
              info.textContent=`${post.pricing} · ${Date.parse(post.nextStart)>now?'Upcoming · ':''}${eventTime(post.nextStart)} · ${post.location} · ${post.address}`;
              item.append(link,info);choices.append(item);
            }
            popup.append(choices);marker.bindPopup(popup,{maxWidth:300});
            marker.on('popupopen',()=>popup.querySelector('a')?.focus());
            marker.on('popupclose',()=>marker.getElement()?.focus());
          }
        }
      };
      redraw(); map.on('zoomend',redraw);
    }).catch(()=>{if(!cancelled)setFailed(true);});
    return()=>{cancelled=true;if(redraw)map.off('zoomend',redraw);layer.clearLayers();};
  }, [listings, now, ready, router]);

  const mappedCount=groupVenues(listings,now).reduce((sum,venue)=>sum+venue.listings.length,0);
  const buttonClass='min-h-11 rounded border border-white/30 px-3 py-2 text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400 disabled:opacity-50';
  return <div className="community-map">
    <div className="mb-3 flex flex-wrap gap-3" role="group" aria-label="Map controls">
      <button type="button" disabled={!ready} onClick={()=>mapRef.current?.fitBounds(CAMPUS_BOUNDS,{padding:[24,24],maxZoom:14})} className={buttonClass}>Show both campuses</button>
      <button type="button" disabled={!ready} aria-pressed={touchInteraction} onClick={()=>setTouchInteraction(v=>!v)} className={buttonClass}>{touchInteraction?'Stop touch interaction':'Enable touch pan and pinch zoom'}</button>
      <a href="#community-list" className={buttonClass}>Skip map to listings</a>
    </div>
    <p id="map-instructions" className="mb-3 text-sm leading-relaxed text-slate-300">Use + / − to zoom. Focus the map and use arrow keys to pan. On touch screens, enable touch interaction to drag or pinch; stop it to scroll the page. Location permission is not needed.</p>
    <div ref={container} tabIndex={0} role="region" aria-label="Waterloo and Laurier listing map" aria-describedby="map-instructions" className={`community-map-canvas ${touchInteraction?'touch-enabled':''}`} />
    {!ready&&!failed&&<p role="status">Loading map…</p>}
    {(failed||tileError)&&<p role="alert" className="mt-3 text-amber-200">{failed?'The map could not load.':'Some map tiles could not load.'} All matching listings and their detail links are available below.</p>}
    <p role="status" className="mt-3 text-sm text-slate-300">{mappedCount ? `${mappedCount} matching posts have confirmed map locations.` : "No matching posts have confirmed map locations. Check the listings below."}</p>
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300" aria-label="Map legend">
      {(['food','merch','supplies'] as const).map(category=><span key={category} className="inline-flex items-center gap-2"><span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-400"><Image src={`/map-icons/${category}.svg`} width={20} height={20} alt=""/></span><span className="capitalize">{category}</span></span>)}
    </div>
    <p className="mt-3 text-sm text-slate-300">P = Pay what you can. Dashed pins are upcoming. Numbered circles group listings; zoom in or choose a post. Only confirmed venue coordinates are plotted.</p>
  </div>;
}
