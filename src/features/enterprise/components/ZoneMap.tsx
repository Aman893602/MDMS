/// <reference types="google.maps" />
import { useEffect, useRef, useState } from 'react';
import type { Zone, ZoneConsumption } from '../types/enterprise';

let mapsPromise: Promise<void> | undefined;
function loadMaps(key: string) {
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const target = window as typeof window & { mdmsMapsReady?: () => void };
    target.mdmsMapsReady = () => { clearTimeout(timer); resolve(); };
    const timer = window.setTimeout(() => { mapsPromise = undefined; script.remove(); reject(new Error('Google Maps timed out.')); }, 20000);
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=mdmsMapsReady&v=weekly`;
    script.async = true;
    script.onerror = () => { clearTimeout(timer); mapsPromise = undefined; script.remove(); reject(new Error('Google Maps could not load.')); };
    document.head.appendChild(script);
  });
  return mapsPromise;
}

export default function ZoneMap({ zones, consumption }: { zones: Zone[]; consumption: ZoneConsumption[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const markers: google.maps.marker.AdvancedMarkerElement[] = [];
    let info: google.maps.InfoWindow | undefined;
    async function initialize() {
      try {
        await loadMaps(key!);
        const [{ Map, InfoWindow }, { AdvancedMarkerElement, PinElement }] = await Promise.all([
          google.maps.importLibrary('maps') as Promise<google.maps.MapsLibrary>,
          google.maps.importLibrary('marker') as Promise<google.maps.MarkerLibrary>,
        ]);
        if (cancelled || !container.current) return;
        setError('');
        const map = new Map(container.current, { center: { lat: 12.92, lng: 74.86 }, zoom: 9, mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID' });
        const bounds = new google.maps.LatLngBounds();
        info = new InfoWindow();
        for (const zone of zones) {
          if (zone.latitude == null || zone.longitude == null) continue;
          const position = { lat: zone.latitude, lng: zone.longitude };
          bounds.extend(position);
          const pin = new PinElement({ background: '#dc2626', borderColor: '#991b1b', glyphColor: '#fff' });
          const marker = new AdvancedMarkerElement({ map, position, title: zone.name, content: pin.element });
          const open = () => {
            const content = document.createElement('div');
            content.style.color = '#172b4d';
            const title = document.createElement('strong'); title.textContent = zone.name; content.append(title);
            for (const line of [zone.status, `${zone.activeUserCount ?? 0} active users`, `${consumption.find(c => c.zoneId === zone.id)?.averageMonthlyConsumption.toLocaleString() ?? 0} kWh this month`, `${zone.criticalAlertCount ?? 0} open critical alerts`]) {
              const paragraph = document.createElement('p'); paragraph.textContent = line; content.append(paragraph);
            }
            info?.setContent(content); info?.open({ map, anchor: marker });
          };
          marker.addListener('click', open);
          pin.element.addEventListener('mouseenter', open);
          markers.push(marker);
        }
        if (markers.length > 1) map.fitBounds(bounds); else if (markers[0]?.position) { map.setCenter(markers[0].position); map.setZoom(12); }
      } catch (failure) { if (!cancelled) setError(failure instanceof Error ? failure.message : 'Unable to load map.'); }
    }
    void initialize();
    return () => { cancelled = true; info?.close(); for (const marker of markers) { google.maps.event.clearInstanceListeners(marker); marker.map = null; } };
  }, [key, zones, consumption, attempt]);
  return <section className="mdms-card">
    <div className="mdms-card-heading"><h2>Zone map</h2><p>Select or hover over a red marker for active users, current-month consumption and critical alerts.</p></div>
    {!key ? <p className="mdms-notice">The map will be available once your trainer provides a Google Maps API key. Zone details are available below.</p> : <>
      {error && <p role="alert">{error} <button className="mdms-button" onClick={() => setAttempt(n => n + 1)}>Retry map</button></p>}
      <div className="mdms-zone-map" ref={container} aria-label="Google Map showing enterprise zones" />
    </>}
    {zones.some(z => z.latitude == null || z.longitude == null) && <p className="mdms-note">Some zones have no map coordinates. Add them in Zone Management.</p>}
  </section>;
}
